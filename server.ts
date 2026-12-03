import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { store } from './server/store';
import {
  getVerificationEmailConfigStatus,
  verifySmtpCredentials,
  sendCompanyVerificationEmail
} from './server/emailMailer';
import { pushService } from './server/pushService';
import { tariroService } from './server/tariroService';
import { User, Product, Order, Review, Announcement, Report, ProductCategory } from './src/types';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function extractAuthUserId(req: Request): string | null {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  if (authHeader) {
    const token = authHeader.replace('Bearer ', '').trim();
    const parts = token.split('_');
    if (parts[0] === 'token' && parts.length >= 2) {
      return parts[1];
    }
    return parts[1] || token;
  }
  if (cookies.agrox_uid) return cookies.agrox_uid;
  if (cookies.agriconnect_token) {
    const parts = cookies.agriconnect_token.split('_');
    return parts[1] || cookies.agriconnect_token;
  }
  return null;
}

function parseCookies(req: Request): Record<string, string> {
  const list: Record<string, string> = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift()?.trim();
      if (key) {
        list[key] = decodeURIComponent(parts.join('='));
      }
    });
  }
  return list;
}

function isDemoIdentifier(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed === 'demo-buyer-alson' || trimmed.startsWith('demo-');
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  const cookies = parseCookies(req);
  return cookies.agriconnect_token || null;
}

function isDemoRequest(req: Request): boolean {
  const token = extractBearerToken(req);
  if (token && token.startsWith('token_demo-')) return true;

  const authUserId = extractAuthUserId(req);
  if (isDemoIdentifier(authUserId)) return true;

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  if (
    isDemoIdentifier(body.userId) ||
    isDemoIdentifier(body.buyerId) ||
    isDemoIdentifier(body.farmerId) ||
    isDemoIdentifier(body.actingUserId) ||
    isDemoIdentifier(body.actingAdminId) ||
    isDemoIdentifier(body.senderId) ||
    isDemoIdentifier(body.reporterId)
  ) {
    return true;
  }

  const query = req.query as Record<string, unknown>;
  if (
    isDemoIdentifier(query.userId) ||
    isDemoIdentifier(query.buyerId) ||
    isDemoIdentifier(query.farmerId) ||
    isDemoIdentifier(query.actingAdminId)
  ) {
    return true;
  }

  if (isDemoIdentifier(req.headers['x-acting-admin-id'])) {
    return true;
  }

  return false;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  const uploadsDir = path.join(process.cwd(), 'uploads');
  const tmpUploadsDir = path.join(uploadsDir, '_tmp');
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(tmpUploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  // Direct binary upload route (mounted before express.json so raw payloads stream cleanly)
  app.post(
    '/api/media/upload',
    express.raw({
      limit: '60mb',
      type: () => true
    }),
    async (req: Request, res: Response) => {
      if (isDemoRequest(req)) {
        return res.status(403).json({
          error: 'Interactive demo sandbox accounts cannot upload media files to production storage.'
        });
      }
      if (process.env.VERCEL === '1') {
        return res.status(400).json({
          error:
            'Direct Firebase Storage upload is required on Vercel deployments so media files bypass serverless size limits.'
        });
      }
      const tempFiles: string[] = [];
      try {
        const buffer = req.body as Buffer;
        if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
          return res.status(400).json({ error: 'No media file received or file is empty.' });
        }

        const rawHeaderType = String(req.headers['x-file-type'] || req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        let rawHeaderName = 'upload';
        try {
          rawHeaderName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload'));
        } catch {
          rawHeaderName = String(req.headers['x-file-name'] || 'upload');
        }
        const extFromName = path.extname(rawHeaderName).toLowerCase();

        const allowedImageTypes = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
          'image/heic',
          'image/heif',
          'image/heic-sequence',
          'image/heif-sequence'
        ];
        const allowedVideoTypes = [
          'video/mp4',
          'video/webm',
          'video/quicktime',
          'video/x-m4v'
        ];

        const isHeic =
          rawHeaderType.includes('heic') ||
          rawHeaderType.includes('heif') ||
          extFromName === '.heic' ||
          extFromName === '.heif';
        const isMov =
          rawHeaderType === 'video/quicktime' || extFromName === '.mov';

        const isImage =
          isHeic ||
          allowedImageTypes.includes(rawHeaderType) ||
          ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'].includes(extFromName);
        const isVideo =
          !isImage &&
          (isMov ||
            allowedVideoTypes.includes(rawHeaderType) ||
            ['.mp4', '.webm', '.mov', '.m4v'].includes(extFromName));

        if (!isImage && !isVideo) {
          return res.status(400).json({
            error:
              'Unsupported media format. Allowed: JPG, PNG, WebP, HEIC/HEIF images and MP4, WebM, MOV videos.'
          });
        }

        if (isImage && buffer.length > 15 * 1024 * 1024) {
          return res.status(400).json({ error: 'Image size exceeds the 15MB limit.' });
        }
        if (isVideo && buffer.length > 50 * 1024 * 1024) {
          return res.status(400).json({ error: 'Video size exceeds the 50MB limit.' });
        }

        const tokenId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
        const safeBase =
          path
            .basename(rawHeaderName, extFromName)
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 40) || 'media';

        if (isImage) {
          const inputExt = extFromName || (isHeic ? '.heic' : '.jpg');
          const tmpInputPath = path.join(tmpUploadsDir, `${tokenId}-${safeBase}${inputExt}`);
          fs.writeFileSync(tmpInputPath, buffer);
          tempFiles.push(tmpInputPath);

          if (isHeic) {
            const outputFileName = `${tokenId}-${safeBase}.jpg`;
            const destPath = path.join(uploadsDir, outputFileName);
            try {
              await execFileAsync(
                'convert',
                [tmpInputPath, '-auto-orient', '-strip', '-quality', '88', destPath],
                { timeout: 30000 }
              );
              const stat = fs.statSync(destPath);
              return res.status(201).json({
                url: `/uploads/${outputFileName}`,
                type: 'image',
                mimeType: 'image/jpeg',
                fileName: `${safeBase}.jpg`,
                originalMimeType: rawHeaderType || 'image/heic',
                convertedFrom: 'heic',
                converted: true,
                size: stat.size
              });
            } catch (convErr: any) {
              console.error('HEIC conversion failed:', convErr?.stderr || convErr?.message);
              return res.status(400).json({
                error:
                  'Could not process this HEIC/HEIF image. Please check that the file is not corrupted and try again.'
              });
            }
          }

          // Standard JPG / PNG / WebP: validate image file integrity (fallback to magic-byte check if ImageMagick is absent)
          try {
            await execFileAsync('identify', [tmpInputPath], { timeout: 10000 });
          } catch (idErr: any) {
            if (idErr?.code === 'ENOENT') {
              const isJpgBytes = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
              const isPngBytes = buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
              const isWebpBytes = buffer.length >= 12 && buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP';
              if (!isJpgBytes && !isPngBytes && !isWebpBytes) {
                return res.status(400).json({
                  error: 'The selected image file appears corrupted or invalid.'
                });
              }
            } else {
              return res.status(400).json({
                error: 'The selected image file appears corrupted or invalid.'
              });
            }
          }

          const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(extFromName)
            ? extFromName
            : rawHeaderType.includes('png')
            ? '.png'
            : rawHeaderType.includes('webp')
            ? '.webp'
            : '.jpg';
          const storedFileName = `${tokenId}-${safeBase}${safeExt}`;
          const destPath = path.join(uploadsDir, storedFileName);
          fs.writeFileSync(destPath, buffer);

          return res.status(201).json({
            url: `/uploads/${storedFileName}`,
            type: 'image',
            mimeType:
              rawHeaderType && rawHeaderType !== 'application/octet-stream'
                ? rawHeaderType
                : safeExt === '.png'
                ? 'image/png'
                : safeExt === '.webp'
                ? 'image/webp'
                : 'image/jpeg',
            fileName: rawHeaderName,
            size: buffer.length
          });
        }

        // Video upload & compatibility processing (MP4, WebM, MOV)
        const inputVideoExt = extFromName || (isMov ? '.mov' : rawHeaderType.includes('webm') ? '.webm' : '.mp4');
        const tmpVideoPath = path.join(tmpUploadsDir, `${tokenId}-${safeBase}${inputVideoExt}`);
        fs.writeFileSync(tmpVideoPath, buffer);
        tempFiles.push(tmpVideoPath);

        let probeData: any = null;
        let ffprobeMissing = false;
        try {
          const { stdout } = await execFileAsync(
            'ffprobe',
            ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', tmpVideoPath],
            { timeout: 15000 }
          );
          probeData = JSON.parse(stdout || '{}');
        } catch (probeErr: any) {
          if (probeErr?.code === 'ENOENT' && !isMov && (inputVideoExt === '.mp4' || inputVideoExt === '.webm')) {
            ffprobeMissing = true;
          } else {
            return res.status(400).json({
              error: 'Unable to inspect video file. The file may be corrupted or not a valid MP4, WebM, or MOV video.'
            });
          }
        }

        const streams = Array.isArray(probeData?.streams) ? probeData.streams : [];
        const videoStream = streams.find((s: any) => s.codec_type === 'video');
        if (!ffprobeMissing && !videoStream) {
          return res.status(400).json({
            error: 'No video stream found inside the uploaded file.'
          });
        }

        const audioStream = streams.find((s: any) => s.codec_type === 'audio');
        const videoCodec = String(videoStream?.codec_name || '').toLowerCase();
        const durationSec = probeData?.format?.duration
          ? Math.round(Number(probeData.format.duration) * 10) / 10
          : undefined;

        const isWebm = inputVideoExt === '.webm' && (ffprobeMissing || videoCodec === 'vp8' || videoCodec === 'vp9' || videoCodec === 'av1');
        const needsTranscode =
          isMov ||
          inputVideoExt === '.m4v' ||
          (!ffprobeMissing && !isWebm && videoCodec !== 'h264');

        let finalVideoFileName = `${tokenId}-${safeBase}${isWebm ? '.webm' : '.mp4'}`;
        const finalVideoPath = path.join(uploadsDir, finalVideoFileName);
        let finalMimeType = isWebm ? 'video/webm' : 'video/mp4';
        let converted = false;

        if (needsTranscode) {
          finalVideoFileName = `${tokenId}-${safeBase}.mp4`;
          const transcodeDest = path.join(uploadsDir, finalVideoFileName);
          const ffmpegArgs = [
            '-y',
            '-i',
            tmpVideoPath,
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '24',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart'
          ];
          if (audioStream) {
            ffmpegArgs.push('-c:a', 'aac', '-b:a', '128k');
          } else {
            ffmpegArgs.push('-an');
          }
          ffmpegArgs.push(transcodeDest);

          try {
            await execFileAsync('ffmpeg', ffmpegArgs, { timeout: 120000 });
            finalMimeType = 'video/mp4';
            converted = true;
          } catch (transcodeErr: any) {
            console.error('MOV/Video transcoding failed:', transcodeErr?.stderr || transcodeErr?.message);
            return res.status(400).json({
              error:
                'Could not convert this video for browser playback. Please verify the file is a valid MOV, MP4, or WebM clip.'
            });
          }
        } else {
          fs.writeFileSync(finalVideoPath, buffer);
        }

        // Generate thumbnail poster frame
        const thumbFileName = `${tokenId}-${safeBase}-thumb.jpg`;
        const thumbDestPath = path.join(uploadsDir, thumbFileName);
        let thumbnailUrl: string | undefined;
        try {
          await execFileAsync(
            'ffmpeg',
            ['-y', '-ss', '00:00:00.5', '-i', path.join(uploadsDir, finalVideoFileName), '-vframes', '1', '-q:v', '3', thumbDestPath],
            { timeout: 15000 }
          );
          if (fs.existsSync(thumbDestPath)) {
            thumbnailUrl = `/uploads/${thumbFileName}`;
          }
        } catch {
          // Retry at timestamp 0 for very short <0.5s videos
          try {
            await execFileAsync(
              'ffmpeg',
              ['-y', '-ss', '0', '-i', path.join(uploadsDir, finalVideoFileName), '-vframes', '1', '-q:v', '3', thumbDestPath],
              { timeout: 15000 }
            );
            if (fs.existsSync(thumbDestPath)) {
              thumbnailUrl = `/uploads/${thumbFileName}`;
            }
          } catch {
            thumbnailUrl = undefined;
          }
        }

        const outStat = fs.statSync(path.join(uploadsDir, finalVideoFileName));
        return res.status(201).json({
          url: `/uploads/${finalVideoFileName}`,
          thumbnailUrl,
          type: 'video',
          mimeType: finalMimeType,
          fileName: converted ? `${safeBase}.mp4` : rawHeaderName,
          originalMimeType: rawHeaderType || (isMov ? 'video/quicktime' : finalMimeType),
          convertedFrom: isMov ? 'mov' : converted ? videoCodec : undefined,
          converted,
          durationSec,
          size: outStat.size
        });
      } catch (err: any) {
        console.error('Media upload failed:', err);
        return res.status(500).json({ error: err?.message || 'Failed to save uploaded media.' });
      } finally {
        for (const f of tempFiles) {
          try {
            if (fs.existsSync(f)) fs.unlinkSync(f);
          } catch {
            // ignore cleanup errors
          }
        }
      }
    }
  );

  // Ensure /api/media/upload body-parser errors (e.g., PayloadTooLargeError) always return JSON, never HTML
  app.use('/api/media/upload', (err: any, _req: Request, res: Response, next: express.NextFunction) => {
    if (!err) return next();
    if (err.type === 'entity.too.large' || err.status === 413) {
      return res.status(413).json({
        error: 'Uploaded file exceeds the maximum upload limit (15MB for images, 50MB for videos).'
      });
    }
    return res.status(err.status || 400).json({
      error: err.message || 'Invalid media upload request.'
    });
  });

  // Raw knowledge document upload route (PDF, DOCX, TXT, MD)
  app.post(
    '/api/tariro/knowledge/upload',
    express.raw({
      limit: '25mb',
      type: () => true
    }),
    async (req: Request, res: Response) => {
      try {
        const actingAdminId = (
          extractAuthUserId(req) ||
          String(req.headers['x-acting-admin-id'] || '').trim()
        );
        const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
        if (!actingAdmin) {
          return res.status(403).json({
            error: 'Unauthorized: active administrator privileges are required to upload knowledge documents.'
          });
        }

        const buffer = req.body as Buffer;
        if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
          return res.status(400).json({ error: 'No document file received.' });
        }

        const decodeHeader = (val: string | string[] | undefined, fallback = ''): string => {
          const raw = Array.isArray(val) ? val[0] : val;
          if (!raw) return fallback;
          try {
            return decodeURIComponent(String(raw));
          } catch {
            return String(raw);
          }
        };

        const fileName = decodeHeader(req.headers['x-file-name'], 'agricultural-guide.pdf');
        const mimeType = decodeHeader(req.headers['x-file-type'], String(req.headers['content-type'] || ''));
        const title = decodeHeader(req.headers['x-doc-title'], fileName);
        const category = decodeHeader(req.headers['x-doc-category'], 'General Agronomy');
        const language = (decodeHeader(req.headers['x-doc-language'], 'en') || 'en') as 'en' | 'sn' | 'nd' | 'multilingual';
        const tagsRaw = decodeHeader(req.headers['x-doc-tags'], '');
        const tags = tagsRaw
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);
        const question = decodeHeader(req.headers['x-doc-question'], '').trim() || undefined;

        const doc = await tariroService.addKnowledgeDocument({
          title,
          question,
          category,
          language,
          tags,
          uploadedBy: actingAdmin.name || actingAdmin.id,
          fileBuffer: buffer,
          fileName,
          mimeType
        });

        return res.status(201).type('application/json').json(doc);
      } catch (err: any) {
        console.error('TARIRO document upload error:', err);
        return res.status(400).json({ error: err?.message || 'Could not process uploaded agricultural document.' });
      }
    }
  );

  app.use(express.json({ limit: '40mb' }));
  app.use(express.urlencoded({ extended: true, limit: '40mb' }));

  // Isolate interactive demo sandbox traffic from reading private data or mutating server state
  app.use('/api', (req: Request, res: Response, next: express.NextFunction) => {
    const reqPath = req.path || '/';
    const hasDemoPathSegment = reqPath
      .split('/')
      .filter(Boolean)
      .some((seg) => {
        try {
          return isDemoIdentifier(decodeURIComponent(seg));
        } catch {
          return isDemoIdentifier(seg);
        }
      });

    if (!isDemoRequest(req) && !hasDemoPathSegment) {
      return next();
    }

    const isSafeDemoReadOnly =
      (req.method === 'GET' &&
        (reqPath === '/health' ||
          reqPath === '/tariro/knowledge' ||
          reqPath.startsWith('/tariro/knowledge/'))) ||
      (req.method === 'POST' && (reqPath === '/auth/logout' || reqPath === '/tariro/chat'));

    if (isSafeDemoReadOnly) {
      (req as any).isDemoSandbox = true;
      return next();
    }

    return res.status(403).type('application/json').json({
      error: 'Interactive demo sandbox accounts cannot read private user data or mutate server state.'
    });
  });

  // --- API Routes ---

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    if (store.isAccountDeleted(null, email)) {
      res.setHeader('Set-Cookie', [
        `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
        `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
      ]);
      return res.status(401).json({ error: 'This account has been permanently deleted.' });
    }

    const user = store.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'No account found with this email address.' });
    }

    if (user.status === 'suspended') {
      res.setHeader('Set-Cookie', [
        `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
        `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
      ]);
      return res.status(403).json({ error: 'Your account has been suspended by the FarmBridge administration. Please contact support at farmbridge2026@gmail.com for assistance.' });
    }

    const token = `token_${user.id}_${Date.now()}`;
    res.setHeader('Set-Cookie', [
      `agrox_uid=${user.id}; Path=/; SameSite=None; Secure; Max-Age=31536000`,
      `agriconnect_token=${token}; Path=/; SameSite=None; Secure; Max-Age=31536000`
    ]);

    return res.json({
      user,
      token
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const {
      id: requestedId,
      name,
      email,
      phone,
      role,
      location,
      farmerProfile,
      buyerProfile,
      avatar,
      emailVerified,
      status
    } = req.body;

    if (!name || !email || !role) {
      return res.status(400).json({ error: 'Name, email, and role are required' });
    }

    if (store.isAccountDeleted(null, email)) {
      return res.status(403).json({
        error: 'This email address belongs to an account that was permanently deleted and cannot be used to register.'
      });
    }

    const existing = store.getUserByEmail(email);
    if (existing) {
      if (existing.status === 'suspended') {
        return res.status(403).json({ error: 'Your account has been suspended by the FarmBridge administration. Please contact support at farmbridge2026@gmail.com for assistance.' });
      }
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const isSeller = role === 'farmer' || role === 'fodder_supplier';
    const idPrefix = role === 'fodder_supplier' ? 'supplier' : role;
    const id = typeof requestedId === 'string' && requestedId.trim()
      ? requestedId.trim()
      : `${idPrefix}-${Date.now()}`;
    const defaultAvatar = isSeller
      ? 'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400'
      : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400';

    const newUser: User = {
      id,
      name,
      email,
      phone: phone || '',
      role,
      avatar: avatar || defaultAvatar,
      location: location || { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
      status: 'active',
      emailVerified: emailVerified !== false,
      createdAt: new Date().toISOString(),
      farmerProfile: isSeller ? (farmerProfile || {
        farmName: role === 'fodder_supplier' ? `${name}'s Fodder Supply` : `${name}'s Farm`,
        farmDescription: role === 'fodder_supplier'
          ? 'Certified livestock fodder, hay bale, and animal feed supplier.'
          : 'Local agricultural producer offering fresh, high quality farm goods.',
        farmingPractices: ['traditional'],
        rating: 5.0,
        totalReviews: 0,
        verified: false,
        contactPreferences: ['phone', 'chat']
      }) : undefined,
      buyerProfile: role === 'buyer' ? (buyerProfile || {
        favoriteCategories: [],
        totalOrdersPlaced: 0
      }) : undefined
    };

    store.createUser(newUser);

    const token = `token_${newUser.id}_${Date.now()}`;
    res.setHeader('Set-Cookie', [
      `agrox_uid=${newUser.id}; Path=/; SameSite=None; Secure; Max-Age=31536000`,
      `agriconnect_token=${token}; Path=/; SameSite=None; Secure; Max-Age=31536000`
    ]);

    return res.status(201).json({
      user: newUser,
      token
    });
  });

  app.post('/api/auth/session', (req: Request, res: Response) => {
    const { userId, user, token } = req.body || {};
    if (userId) {
      const existingById = store.getUserById(userId);
      const existingByEmail = user?.email ? store.getUserByEmail(user.email) : undefined;
      if (
        existingById?.status === 'suspended' ||
        existingByEmail?.status === 'suspended' ||
        user?.status === 'suspended'
      ) {
        res.setHeader('Set-Cookie', [
          `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
          `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
        ]);
        return res.status(403).json({ error: 'Your account has been suspended by the FarmBridge administration.' });
      }
      if (user && !existingById) {
        store.createUser(user);
      }
      const sessionToken = token || `token_${userId}_${Date.now()}`;
      res.setHeader('Set-Cookie', [
        `agrox_uid=${userId}; Path=/; SameSite=None; Secure; Max-Age=31536000`,
        `agriconnect_token=${sessionToken}; Path=/; SameSite=None; Secure; Max-Age=31536000`
      ]);
      return res.json({ success: true, userId });
    }
    return res.status(400).json({ error: 'userId required' });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    res.setHeader('Set-Cookie', [
      `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
      `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
    ]);
    return res.json({ success: true });
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const { email } = req.body;
    const user = store.getUserByEmail(email);
    if (!user) {
      return res.status(404).json({ error: 'No account registered with this email.' });
    }
    // Simulation
    return res.json({ message: `Password reset instructions sent to ${email}. Check your inbox.` });
  });

  app.get('/api/auth/verification-config', (_req: Request, res: Response) => {
    const status = getVerificationEmailConfigStatus();
    return res.json({
      companySmtpConfigured: status.companySmtpConfigured,
      firebaseAdminConfigured: status.firebaseAdminConfigured,
      ready: status.ready,
      senderEmail: status.senderEmail,
      smtpHost: status.smtpHost,
      smtpPort: status.smtpPort
    });
  });

  app.get('/api/auth/verify-smtp', async (_req: Request, res: Response) => {
    const result = await verifySmtpCredentials();
    return res.json(result);
  });

  app.post('/api/auth/send-company-verification', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const idToken = (req.body?.idToken || bearerToken || '').trim();
    if (!idToken) {
      return res.status(400).json({
        sent: false,
        fallbackToFirebaseDefault: true,
        error: 'Firebase ID token is required.'
      });
    }

    const result = await sendCompanyVerificationEmail({
      idToken,
      continueUrl: typeof req.body?.continueUrl === 'string' ? req.body.continueUrl : undefined,
      newEmail: typeof req.body?.newEmail === 'string' ? req.body.newEmail : undefined
    });
    return res.json(result);
  });

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const email = (req.query.email as string | undefined)?.trim();
    const uid = (req.query.uid as string | undefined)?.trim();
    const deleted = store.isAccountDeleted(uid, email);
    const byId = uid ? store.getUserById(uid) : undefined;
    const byEmail = email ? store.getUserByEmail(email) : undefined;
    const suspended = byId?.status === 'suspended' || byEmail?.status === 'suspended';
    return res.json({
      suspended,
      deleted,
      status: deleted ? 'deleted' : suspended ? 'suspended' : (byId?.status || byEmail?.status || 'unknown')
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const cookies = parseCookies(req);
    const authHeader = req.headers.authorization;
    let userId: string | null = null;

    if (authHeader) {
      const token = authHeader.replace('Bearer ', '').trim();
      const parts = token.split('_');
      userId = parts[1] || token;
    } else if (cookies.agrox_uid) {
      userId = cookies.agrox_uid;
    } else if (cookies.agriconnect_token) {
      const parts = cookies.agriconnect_token.split('_');
      userId = parts[1] || cookies.agriconnect_token;
    }

    if (userId) {
      const user = store.getUserById(userId);
      if (user) {
        if (user.status === 'suspended') {
          res.setHeader('Set-Cookie', [
            `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
            `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
          ]);
          return res.json({ user: null, suspended: true });
        }
        return res.json({ user });
      }
    }

    return res.json({ user: null });
  });

  // --- Categories ---
  app.get('/api/categories', (_req: Request, res: Response) => {
    res.json(store.getCategories());
  });

  app.post('/api/categories', (req: Request, res: Response) => {
    const { name, icon, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const newCategory: ProductCategory = {
      id: `cat-${Date.now()}`,
      name,
      slug,
      icon: icon || 'Package',
      description: description || ''
    };
    store.addCategory(newCategory);
    res.status(201).json(newCategory);
  });

  // --- Products ---
  app.get('/api/products', (req: Request, res: Response) => {
    const {
      search,
      category,
      province,
      city,
      minPrice,
      maxPrice,
      availability,
      farmerId,
      isOrganic,
      sortBy
    } = req.query;

    const products = store.getProducts({
      search: search as string,
      category: category as string,
      province: province as string,
      city: city as string,
      minPrice: minPrice ? parseFloat(minPrice as string) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
      availability: availability as string,
      farmerId: farmerId as string,
      isOrganic: isOrganic === 'true',
      sortBy: sortBy as string
    });

    res.json(products);
  });

  app.get('/api/products/:id', (req: Request, res: Response) => {
    const product = store.getProductById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(product);
  });

  app.post('/api/products', (req: Request, res: Response) => {
    try {
      const {
        farmerId,
        farmerName,
        farmerAvatar,
        farmName,
        sellerRole,
        name,
        category,
        categoryName,
        description,
        price,
        unit,
        quantityAvailable,
        minOrderQuantity,
        images,
        location,
        harvestDate,
        expiryDate,
        isOrganic,
        availability,
        additionalNotes
      } = req.body || {};

      if (!name || price === undefined || price === null || !unit) {
        return res.status(400).json({ error: 'Missing required produce listing fields (name, price, unit)' });
      }

      const numPrice = typeof price === 'number' ? price : parseFloat(price);
      if (isNaN(numPrice) || numPrice <= 0) {
        return res.status(400).json({ error: 'Please provide a valid price greater than 0.' });
      }

      const numQty = quantityAvailable !== undefined ? (typeof quantityAvailable === 'number' ? quantityAvailable : parseFloat(quantityAvailable)) : 50;
      const numMin = minOrderQuantity !== undefined ? (typeof minOrderQuantity === 'number' ? minOrderQuantity : parseFloat(minOrderQuantity)) : 1;

      // Check if farmer exists in store; if not, use provided metadata from request safely
      const existingFarmer = farmerId ? store.getUserById(farmerId) : undefined;
      const finalFarmerId = farmerId || existingFarmer?.id || 'farmer-1';
      const finalFarmerName = (farmerName || existingFarmer?.name || 'Local Producer').toString().trim();
      const finalFarmerAvatar = farmerAvatar || existingFarmer?.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400';
      const finalFarmName = (farmName || existingFarmer?.farmerProfile?.farmName || `${finalFarmerName}'s Farm`).toString().trim();
      const finalSellerRole = sellerRole || existingFarmer?.role || (category === 'cat-fodder' ? 'fodder_supplier' : 'farmer');

      const finalLocation = location || (existingFarmer?.location ? {
        province: existingFarmer.location?.province || 'Harare',
        city: existingFarmer.location?.city || 'Harare',
        community: existingFarmer.location?.community || 'Direct Market',
        address: existingFarmer.farmerProfile?.address || 'Direct Farm Gate'
      } : {
        province: 'Harare',
        city: 'Harare',
        community: 'Direct Market',
        address: 'Direct Farm Gate'
      });

      const defaultImages = [
        'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&q=80&w=800'
      ];

      const newProduct: Product = {
        id: `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        farmerId: finalFarmerId,
        farmerName: finalFarmerName,
        farmerAvatar: finalFarmerAvatar,
        farmName: finalFarmName,
        sellerRole: finalSellerRole,
        name: name.toString().trim(),
        category: category || 'cat-veg',
        categoryName: categoryName || 'Vegetables',
        description: description ? description.toString().trim() : `${name} freshly harvested from ${finalFarmName}.`,
        price: numPrice,
        unit: (unit || 'kg').toString().trim(),
        quantityAvailable: isNaN(numQty) ? 50 : Math.max(0, numQty),
        minOrderQuantity: isNaN(numMin) ? 1 : Math.max(1, numMin),
        images: (Array.isArray(images) && images.length > 0 && images[0]) ? images : defaultImages,
        location: finalLocation,
        harvestDate: harvestDate || undefined,
        expiryDate: expiryDate || undefined,
        availability: availability || (numQty <= 0 ? 'out_of_stock' : numQty <= 10 ? 'low_stock' : 'available'),
        isOrganic: Boolean(isOrganic),
        featured: false,
        rating: 5.0,
        reviewsCount: 0,
        additionalNotes: additionalNotes ? additionalNotes.toString().trim() : '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      store.createProduct(newProduct);
      return res.status(201).json(newProduct);
    } catch (err: any) {
      console.error('Error creating product in /api/products:', err);
      return res.status(500).json({ error: err?.message || 'Server error creating produce listing' });
    }
  });

  app.put('/api/products/:id', (req: Request, res: Response) => {
    try {
      const updated = store.updateProduct(req.params.id, req.body);
      if (!updated) {
        // Safe auto-upsert if store was cleared or reloaded
        const fallbackProd: Product = {
          id: req.params.id,
          farmerId: req.body.farmerId || 'farmer-1',
          farmerName: req.body.farmerName || 'Local Producer',
          farmerAvatar: req.body.farmerAvatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400',
          farmName: req.body.farmName || 'Direct Farm Gate',
          name: req.body.name || 'Produce Item',
          category: req.body.category || 'cat-veg',
          categoryName: req.body.categoryName || 'Vegetables',
          description: req.body.description || '',
          price: parseFloat(req.body.price) || 1.0,
          unit: req.body.unit || 'kg',
          quantityAvailable: parseFloat(req.body.quantityAvailable) || 10,
          minOrderQuantity: parseFloat(req.body.minOrderQuantity) || 1,
          images: req.body.images || ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&q=80&w=800'],
          location: req.body.location || { province: 'Harare', city: 'Harare', community: 'Direct' },
          availability: req.body.availability || 'available',
          isOrganic: Boolean(req.body.isOrganic),
          featured: false,
          rating: 5.0,
          reviewsCount: 0,
          additionalNotes: req.body.additionalNotes || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          ...req.body
        };
        store.createProduct(fallbackProd);
        return res.json(fallbackProd);
      }
      return res.json(updated);
    } catch (err: any) {
      console.error('Error updating product:', err);
      return res.status(500).json({ error: err?.message || 'Failed to update produce listing' });
    }
  });

  app.delete('/api/products/:id', (req: Request, res: Response) => {
    try {
      const success = store.deleteProduct(req.params.id);
      if (!success) {
        return res.status(404).json({ error: 'Product not found or already removed' });
      }
      return res.json({ message: 'Product deleted successfully' });
    } catch (err: any) {
      console.error('Error deleting product:', err);
      return res.status(500).json({ error: 'Failed to delete produce listing' });
    }
  });

  app.put('/api/products/:id/toggle-status', (req: Request, res: Response) => {
    try {
      const { availability } = req.body || {};
      const updated = store.updateProductAvailability(req.params.id, availability || 'available');
      if (!updated) {
        return res.status(404).json({ error: 'Product not found' });
      }
      return res.json(updated);
    } catch (err: any) {
      console.error('Error toggling product status:', err);
      return res.status(500).json({ error: 'Failed to update availability status' });
    }
  });

  // --- Orders ---
  app.get('/api/orders', (req: Request, res: Response) => {
    const { userId, role, farmerId, status } = req.query;
    const orders = store.getOrders({
      userId: userId as string,
      role: role as string,
      farmerId: farmerId as string,
      status: status as string
    });
    res.json(orders);
  });

  app.get('/api/orders/:id', (req: Request, res: Response) => {
    const order = store.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  });

  app.post('/api/orders', (req: Request, res: Response) => {
    const {
      id,
      orderNumber,
      checkoutGroupId,
      buyerId,
      buyerName,
      buyerPhone,
      buyerEmail,
      farmerId,
      farmerName,
      farmName,
      items,
      subtotalAmount,
      deliveryFee,
      totalAmount,
      deliveryMethod,
      deliveryAddress,
      deliveryLocation,
      pickupLocation,
      pickupTimeWindow,
      pickupInstructions,
      paymentMethod,
      proofOfPaymentUrl,
      proofOfPaymentFileName,
      paymentReference,
      farmerPaymentDetails,
      buyerNotes
    } = req.body;

    if (!buyerId || !farmerId || !items || !items.length) {
      return res.status(400).json({ error: 'Buyer, Farmer and Order Items are required' });
    }

    if (id) {
      const existingOrder = store.getOrderById(id);
      if (existingOrder) {
        return res.status(200).json(existingOrder);
      }
    }

    const buyer = store.getUserById(buyerId);
    const farmer = store.getUserById(farmerId);

    // Verify stock availability where product exists in backend store
    for (const item of items) {
      const prod = store.getProductById(item.productId);
      if (prod && prod.quantityAvailable < item.quantity) {
        return res.status(400).json({
          error: `Insufficient stock for ${prod.name}. Available: ${prod.quantityAvailable} ${prod.unit}, Requested: ${item.quantity}`
        });
      }
    }

    const resolvedFarmerName = farmer?.name || farmerName || 'Local Producer';
    const resolvedFarmName = farmer?.farmerProfile?.farmName || farmName || `${resolvedFarmerName}'s Farm`;
    const resolvedPickupLocation = pickupLocation || (deliveryMethod === 'pickup' ? {
      farmName: resolvedFarmName,
      address: farmer?.farmerProfile?.address || farmer?.location?.address || `${farmer?.location?.city || 'Local'}, ${farmer?.location?.province || 'Zimbabwe'}`,
      city: farmer?.location?.city,
      province: farmer?.location?.province,
      instructions: farmer?.farmerProfile?.pickupInstructions || pickupInstructions || 'Collect at the farm gate dispatch point.',
      phone: farmer?.phone || farmer?.farmerProfile?.whatsapp
    } : undefined);

    const newOrder = store.createOrder({
      id,
      orderNumber,
      checkoutGroupId,
      buyerId,
      buyerName: buyer?.name || buyerName || 'Marketplace Buyer',
      buyerPhone: buyer?.phone || buyerPhone || '',
      buyerEmail: buyer?.email || buyerEmail || '',
      farmerId,
      farmerName: resolvedFarmerName,
      farmName: resolvedFarmName,
      items: items.map((item: any) => ({ ...item, farmerId: item.farmerId || farmerId })),
      subtotalAmount: subtotalAmount !== undefined ? parseFloat(subtotalAmount) : undefined,
      deliveryFee: deliveryFee !== undefined ? parseFloat(deliveryFee) : 0,
      totalAmount: parseFloat(totalAmount),
      status: 'received',
      deliveryMethod: deliveryMethod === 'pickup' ? 'pickup' : 'delivery',
      deliveryAddress: deliveryAddress || deliveryLocation?.formattedAddress || buyer?.location?.address,
      deliveryLocation,
      pickupLocation: resolvedPickupLocation,
      pickupTimeWindow,
      pickupInstructions: pickupInstructions || resolvedPickupLocation?.instructions,
      paymentMethod: paymentMethod || 'cash_on_delivery',
      paymentStatus: 'awaiting_payment',
      proofOfPaymentUrl,
      proofOfPaymentFileName,
      paymentReference,
      farmerPaymentDetails: farmerPaymentDetails || {
        ...(farmer?.farmerProfile?.paymentInfo || {}),
        phone: farmer?.phone
      },
      buyerNotes
    });

    res.status(201).json(newOrder);
  });

  app.put('/api/orders/:id/status', (req: Request, res: Response) => {
    const { status, note, pickupTimeWindow, pickupInstructions } = req.body;
    if (!status) return res.status(400).json({ error: 'Status is required' });

    const order = store.updateOrderStatus(req.params.id, status, note, pickupTimeWindow, pickupInstructions);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    res.json(order);
  });

  app.put('/api/orders/:id/payment', (req: Request, res: Response) => {
    const { paymentStatus, reason } = req.body || {};
    if (!paymentStatus) return res.status(400).json({ error: 'paymentStatus is required' });

    const order = store.updateOrderPaymentStatus(req.params.id, paymentStatus, reason);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    res.json(order);
  });

  app.put('/api/orders/:id/pop', (req: Request, res: Response) => {
    const { proofOfPaymentUrl, proofOfPaymentFileName, paymentReference } = req.body || {};
    if (!proofOfPaymentUrl) return res.status(400).json({ error: 'Proof of payment file is required' });

    const order = store.submitOrderPop(req.params.id, {
      proofOfPaymentUrl,
      proofOfPaymentFileName,
      paymentReference
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    res.json(order);
  });

  // --- Reviews ---
  app.get('/api/reviews', (req: Request, res: Response) => {
    const { farmerId, productId, buyerId } = req.query;
    res.json(store.getReviews(farmerId as string, productId as string, buyerId as string));
  });

  const handleCreateOrderReview = (req: Request, res: Response) => {
    const orderId = req.params.id || req.body?.orderId;
    const {
      rating,
      qualityRating,
      communicationRating,
      deliveryRating,
      comment,
      buyerId,
      buyerName,
      buyerAvatar,
      farmerId,
      productId,
      productName,
      orderNumber,
      orderStatus
    } = req.body || {};

    const numRating = Number(rating);
    if (!orderId || !Number.isFinite(numRating) || numRating < 1 || numRating > 5 || !buyerId || !farmerId) {
      return res.status(400).json({ error: 'Order ID, star rating (1-5), buyerId, and farmerId are required.' });
    }

    const buyer = store.getUserById(buyerId);
    try {
      const review = store.createReview({
        orderId,
        orderNumber,
        productId,
        productName,
        farmerId,
        buyerId,
        buyerName: buyer?.name || buyerName || 'Verified Buyer',
        buyerAvatar:
          buyer?.avatar ||
          buyerAvatar ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
        rating: Math.round(numRating),
        qualityRating: qualityRating ? parseInt(qualityRating, 10) : undefined,
        communicationRating: communicationRating ? parseInt(communicationRating, 10) : undefined,
        deliveryRating: deliveryRating ? parseInt(deliveryRating, 10) : undefined,
        comment: typeof comment === 'string' ? comment.trim() : '',
        orderStatus
      });

      return res.status(201).json(review);
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN_BUYER') {
        return res.status(403).json({ error: 'Only the buyer who placed this order can rate it.' });
      }
      if (err?.message === 'ORDER_NOT_DONE') {
        return res.status(400).json({ error: 'Ratings become available only after the order has reached Done status.' });
      }
      if (err?.message === 'DUPLICATE_REVIEW') {
        return res.status(409).json({ error: 'You have already rated this completed order.' });
      }
      return res.status(400).json({ error: err?.message || 'Could not submit order rating.' });
    }
  };

  app.post('/api/orders/:id/review', handleCreateOrderReview);
  app.post('/api/reviews', handleCreateOrderReview);

  // --- Conversations & Messages ---
  app.get('/api/conversations', (req: Request, res: Response) => {
    const userId = req.query.userId as string;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    res.json(store.getConversationsForUser(userId));
  });

  app.get('/api/conversations/:id/messages', (req: Request, res: Response) => {
    res.json(store.getMessages(req.params.id));
  });

  app.post('/api/messages', (req: Request, res: Response) => {
    try {
      const {
        conversationId,
        senderId,
        recipientId,
        text,
        productId,
        productSnippet,
        postReference,
        requestReference,
        orderId,
        requestId,
        postId,
        senderName,
        senderAvatar,
        senderRole,
        recipientName,
        recipientAvatar,
        recipientRole,
        recipientFarmName
      } = req.body || {};
      if (!senderId || !recipientId || !text) {
        return res.status(400).json({ error: 'Sender, recipient and message text are required' });
      }

      const result = store.sendMessage({
        conversationId,
        senderId,
        recipientId,
        text,
        productId,
        productSnippet,
        postReference,
        requestReference,
        orderId,
        requestId,
        postId,
        senderName,
        senderAvatar,
        senderRole,
        recipientName,
        recipientAvatar,
        recipientRole,
        recipientFarmName
      });

      return res.status(201).json(result);
    } catch (err: any) {
      console.error('Error sending message:', err);
      return res.status(500).json({ error: err?.message || 'Failed to send message' });
    }
  });

  app.put('/api/conversations/:id/read', (req: Request, res: Response) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    store.markConversationRead(req.params.id, userId);
    res.json({ success: true });
  });

  // --- Notifications ---
  app.get('/api/notifications', (req: Request, res: Response) => {
    const userId = req.query.userId as string;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    res.json(store.getNotifications(userId));
  });

  app.put('/api/notifications/:id/read', (req: Request, res: Response) => {
    store.markNotificationRead(req.params.id);
    res.json({ success: true });
  });

  app.put('/api/notifications/read-all', (req: Request, res: Response) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    store.markAllNotificationsRead(userId);
    res.json({ success: true });
  });

  // --- Favorites ---
  app.get('/api/favorites', (req: Request, res: Response) => {
    const userId = req.query.userId as string;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    res.json(store.getFavorites(userId));
  });

  app.post('/api/favorites/toggle', (req: Request, res: Response) => {
    const { userId, productId } = req.body;
    if (!userId || !productId) return res.status(400).json({ error: 'userId and productId required' });
    res.json(store.toggleFavorite(userId, productId));
  });

  // --- Announcements ---
  app.get('/api/announcements', (req: Request, res: Response) => {
    try {
      const role = req.query.role as string;
      const data = store.getAnnouncements(role);
      res.json(data);
    } catch (err: any) {
      console.error('Error fetching announcements:', err);
      res.status(500).json({ error: 'Failed to retrieve announcements' });
    }
  });

  app.post('/api/announcements', (req: Request, res: Response) => {
    try {
      const { title, content, message, text, priority, targetAudience, author, authorRole, authorAvatar, category, pinned } = req.body || {};
      if (authorRole && authorRole !== 'admin') {
        return res.status(403).json({ error: 'Only platform administrators can publish announcements.' });
      }
      const finalTitle = (title || '').toString().trim();
      const finalContent = (content || message || text || '').toString().trim();

      if (!finalTitle || !finalContent) {
        return res.status(400).json({ error: 'Both Title and Message content are required to publish an announcement.' });
      }

      const newAnn = store.createAnnouncement({
        title: finalTitle,
        content: finalContent,
        priority: priority || 'normal',
        targetAudience: targetAudience || 'all',
        author: author || 'agroX Admin Team',
        authorRole: 'admin',
        authorAvatar: authorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
        category: category || 'general',
        pinned: Boolean(pinned)
      });

      return res.status(201).json(newAnn);
    } catch (err: any) {
      console.error('Error creating announcement on server:', err);
      return res.status(500).json({ error: err?.message || 'Server error while publishing announcement.' });
    }
  });

  app.post('/api/announcements/:id/react', (req: Request, res: Response) => {
    try {
      const { reaction } = req.body || {};
      const updated = store.reactToAnnouncement(req.params.id, reaction || '👍');
      if (!updated) return res.status(404).json({ error: 'Announcement not found' });
      res.json(updated);
    } catch (err: any) {
      console.error('Error reacting to announcement:', err);
      res.status(500).json({ error: 'Failed to record reaction' });
    }
  });

  app.delete('/api/announcements/:id', (req: Request, res: Response) => {
    try {
      const deleted = store.deleteAnnouncement(req.params.id);
      if (!deleted) return res.status(404).json({ error: 'Announcement not found' });
      res.json({ success: true });
    } catch (err: any) {
      console.error('Error deleting announcement:', err);
      res.status(500).json({ error: 'Failed to remove announcement' });
    }
  });

  // --- Reports ---
  app.get('/api/reports', (_req: Request, res: Response) => {
    res.json(store.getReports());
  });

  app.post('/api/reports', (req: Request, res: Response) => {
    const { reporterId, reportedItemId, itemType, itemTitle, reason, description } = req.body;
    if (!reporterId || !reportedItemId || !reason) {
      return res.status(400).json({ error: 'Missing report parameters' });
    }

    const reporter = store.getUserById(reporterId);
    const newReport = store.createReport({
      reporterId,
      reporterName: reporter?.name || 'Anonymous User',
      reportedItemId,
      itemType: itemType || 'product',
      itemTitle: itemTitle || 'Item',
      reason,
      description: description || ''
    });

    res.status(201).json(newReport);
  });

  app.put('/api/reports/:id/resolve', (req: Request, res: Response) => {
    const { status, adminNotes } = req.body;
    const resolved = store.resolveReport(req.params.id, status, adminNotes);
    if (!resolved) return res.status(404).json({ error: 'Report not found' });
    res.json(resolved);
  });

  // --- Users & Profiles (Admin / Farmer) ---
  app.get('/api/users', (_req: Request, res: Response) => {
    res.json(store.getUsers());
  });

  app.get('/api/farmers/:id', (req: Request, res: Response) => {
    const farmer = store.getUserById(req.params.id);
    if (!farmer || (farmer.role !== 'farmer' && farmer.role !== 'fodder_supplier')) {
      return res.status(404).json({ error: 'Producer not found' });
    }
    const products = store.getProducts({ farmerId: farmer.id });
    const reviews = store.getReviews(farmer.id);
    res.json({
      farmer,
      products,
      reviews
    });
  });

  app.put('/api/users/:id', (req: Request, res: Response) => {
    const targetUserId = req.params.id;
    const actingUserId = (extractAuthUserId(req) || req.body?.actingUserId || '').trim();
    const actingUser = actingUserId ? store.getUserById(actingUserId) : undefined;
    const isAdminActor = Boolean(actingUser && actingUser.role === 'admin' && actingUser.status !== 'suspended');

    const existing = store.getUserById(targetUserId);
    const body = (req.body || {}) as Record<string, any>;

    if (!isAdminActor) {
      const normalizeStr = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());
      const triedChangingName =
        (body.name !== undefined && existing && normalizeStr(body.name) !== normalizeStr(existing.name)) ||
        (body.fullName !== undefined && existing && normalizeStr(body.fullName) !== normalizeStr(existing.name));
      const triedChangingPhone =
        body.phone !== undefined && existing && normalizeStr(body.phone) !== normalizeStr(existing.phone);
      const triedChangingRole =
        body.role !== undefined && existing && body.role !== existing.role;
      const isEmailVerificationActivation =
        Boolean(existing) &&
        existing.status === 'pending_verification' &&
        body.status === 'active' &&
        body.emailVerified === true &&
        actingUserId === targetUserId;

      const triedChangingStatus =
        body.status !== undefined &&
        existing &&
        body.status !== existing.status &&
        !isEmailVerificationActivation;

      if (triedChangingName || triedChangingPhone) {
        return res.status(403).json({
          error: 'Full name and phone number are protected and can only be changed through FarmBridge Support.'
        });
      }
      if (triedChangingRole || triedChangingStatus) {
        return res.status(403).json({
          error: 'Only an administrator can modify account role or status.'
        });
      }
    }

    // Never allow password/credential injection or unintended locked-field overwrites
    const sanitizedUpdates: Partial<User> = {};
    if (isAdminActor) {
      if (body.name !== undefined) sanitizedUpdates.name = body.name;
      if (body.phone !== undefined) sanitizedUpdates.phone = body.phone;
    }
    if (body.avatar !== undefined) sanitizedUpdates.avatar = body.avatar;
    if (body.location !== undefined) sanitizedUpdates.location = body.location;
    if (body.farmerProfile !== undefined) sanitizedUpdates.farmerProfile = body.farmerProfile;
    if (body.buyerProfile !== undefined) sanitizedUpdates.buyerProfile = body.buyerProfile;
    if (body.emailVerified !== undefined) sanitizedUpdates.emailVerified = body.emailVerified;
    if (body.status === 'active' && body.emailVerified === true && existing?.status === 'pending_verification') {
      sanitizedUpdates.status = 'active';
    }

    let updated = store.updateUser(targetUserId, sanitizedUpdates);
    if (!updated) {
      const fallbackUser: User = {
        id: targetUserId,
        name: body.name || 'Producer User',
        email: body.email || `${targetUserId}@farmbridge.local`,
        role: body.role || (targetUserId.startsWith('farmer') ? 'farmer' : 'buyer'),
        phone: body.phone || '',
        avatar: body.avatar || '',
        location: body.location || { country: 'Zimbabwe', province: 'Harare', city: 'Harare' },
        status: 'active',
        createdAt: new Date().toISOString(),
        ...sanitizedUpdates
      };
      store.createUser(fallbackUser);
      updated = fallbackUser;
    }
    return res.json(updated);
  });

  app.put('/api/users/:id/status', (req: Request, res: Response) => {
    const { status, email } = req.body;
    const updated = store.toggleUserStatus(req.params.id, status, email);
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  });

  // Admin: Edit farmer / fodder supplier profile (no password/credential changes)
  app.put('/api/admin/users/:id/profile', (req: Request, res: Response) => {
    const targetUserId = req.params.id?.trim();
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
    const actingAdmin = actingAdminId ? store.getUserById(actingAdminId) : undefined;

    if (!actingAdmin || actingAdmin.role !== 'admin' || actingAdmin.status === 'suspended') {
      return res.status(403).json({
        error: 'Unauthorized: active administrator privileges are required to edit farmer accounts.'
      });
    }

    const body = (req.body || {}) as Record<string, any>;
    const forbiddenCredentialKeys = ['password', 'newPassword', 'passwordHash', 'credentials', 'pin'];
    if (forbiddenCredentialKeys.some(k => body[k] !== undefined)) {
      return res.status(400).json({
        error: 'Password and login credentials cannot be modified from the Admin Panel.'
      });
    }

    const existing = store.getUserById(targetUserId);
    const targetRole = existing?.role || body.role;
    if (existing && existing.role !== 'farmer' && existing.role !== 'fodder_supplier') {
      return res.status(400).json({
        error: 'This endpoint is restricted to editing farmer and fodder supplier profiles.'
      });
    }

    const fullName = body.name !== undefined ? String(body.name).trim() : existing?.name;
    if (body.name !== undefined && !fullName) {
      return res.status(400).json({ error: 'Farmer full name cannot be empty.' });
    }

    const result = store.adminUpdateFarmerProfile(
      targetUserId,
      {
        name: fullName,
        phone: body.phone !== undefined ? String(body.phone).trim() : undefined,
        email: body.email,
        avatar: body.avatar,
        role: targetRole,
        location: body.location,
        farmerProfile: body.farmerProfile
      },
      { id: actingAdmin.id, name: actingAdmin.name },
      typeof body.note === 'string' ? body.note.trim() : undefined
    );

    if (!result) {
      return res.status(404).json({ error: 'Target farmer account not found.' });
    }

    return res.json(result);
  });

  // Support Requests for Locked Identity Details (Full Name / Phone Number)
  app.get('/api/support-requests', (req: Request, res: Response) => {
    const userId = req.query.userId as string | undefined;
    const status = req.query.status as string | undefined;
    return res.json(store.getSupportRequests({ userId, status }));
  });

  app.post('/api/support-requests', (req: Request, res: Response) => {
    try {
      const {
        id,
        userId,
        userRole,
        currentName,
        currentPhone,
        userEmail,
        requestType,
        requestedName,
        requestedPhone,
        reason
      } = req.body || {};

      if (!userId || !requestType || !reason || !String(reason).trim()) {
        return res.status(400).json({
          error: 'User ID, request type, and reason are required to submit a support request.'
        });
      }

      if ((requestType === 'name' || requestType === 'both') && (!requestedName || !String(requestedName).trim())) {
        return res.status(400).json({ error: 'Please provide the requested new full name.' });
      }
      if ((requestType === 'phone' || requestType === 'both') && (!requestedPhone || !String(requestedPhone).trim())) {
        return res.status(400).json({ error: 'Please provide the requested new phone number.' });
      }

      const created = store.createSupportRequest({
        id,
        userId: String(userId).trim(),
        userRole: userRole || 'buyer',
        currentName: String(currentName || '').trim() || 'FarmBridge User',
        currentPhone: currentPhone ? String(currentPhone).trim() : '',
        userEmail: String(userEmail || '').trim(),
        requestType,
        requestedName: requestedName ? String(requestedName).trim() : undefined,
        requestedPhone: requestedPhone ? String(requestedPhone).trim() : undefined,
        reason: String(reason).trim()
      });

      return res.status(201).json(created);
    } catch (err: any) {
      console.error('Error creating support request:', err);
      return res.status(500).json({ error: err?.message || 'Failed to submit support request.' });
    }
  });

  app.put('/api/support-requests/:id', (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
    const actingAdmin = actingAdminId ? store.getUserById(actingAdminId) : undefined;
    if (!actingAdmin || actingAdmin.role !== 'admin' || actingAdmin.status === 'suspended') {
      return res.status(403).json({
        error: 'Unauthorized: active administrator privileges are required to update support requests.'
      });
    }

    const { status, adminNotes } = req.body || {};
    if (!status || !['pending', 'in_review', 'resolved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Valid support request status is required.' });
    }

    const updated = store.updateSupportRequest(req.params.id, {
      status,
      adminNotes: typeof adminNotes === 'string' ? adminNotes.trim() : undefined,
      resolvedBy: actingAdmin.id,
      adminName: actingAdmin.name
    });

    if (!updated) return res.status(404).json({ error: 'Support request not found.' });
    return res.json(updated);
  });

  app.get('/api/admin/audit-logs', (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || (req.query.actingAdminId as string | undefined) || '').trim();
    const actingAdmin = actingAdminId ? store.getUserById(actingAdminId) : undefined;
    if (!actingAdmin || actingAdmin.role !== 'admin' || actingAdmin.status === 'suspended') {
      return res.status(403).json({
        error: 'Unauthorized: administrator privileges are required to view audit logs.'
      });
    }
    const affectedUserId = req.query.affectedUserId as string | undefined;
    return res.json(store.getAdminAuditLogs(affectedUserId));
  });

  const handleDeleteOwnAccount = (req: Request, res: Response) => {
    const targetUserId = (req.params.id || req.body?.userId || '').trim();
    const actingUserId = (extractAuthUserId(req) || req.body?.actingUserId || '').trim();

    if (!targetUserId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    // Enforce self-only account deletion (prevent deleting another user's account)
    if (!actingUserId || actingUserId !== targetUserId) {
      return res.status(403).json({
        error: 'Unauthorized: you can only permanently delete your own FarmBridge account.'
      });
    }

    const result = store.deleteUserAccount(targetUserId);
    if (!result.success) {
      return res.status(409).json({
        error: result.error || 'Cannot delete account while active orders remain open.',
        activeOrderNumbers: result.activeOrderNumbers || []
      });
    }

    res.setHeader('Set-Cookie', [
      `agrox_uid=; Path=/; SameSite=None; Secure; Max-Age=0`,
      `agriconnect_token=; Path=/; SameSite=None; Secure; Max-Age=0`
    ]);

    return res.json({
      success: true,
      message: 'Your FarmBridge account has been permanently deleted and transaction logs anonymized.'
    });
  };

  app.post('/api/account/delete', handleDeleteOwnAccount);
  app.post('/api/users/:id/delete', handleDeleteOwnAccount);

  const handleAdminDeleteUser = (req: Request, res: Response) => {
    const targetUserId = (req.params.id || req.body?.userId || '').trim();
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();

    if (!targetUserId) {
      return res.status(400).json({ error: 'Target user ID is required.' });
    }

    const actingAdmin = actingAdminId ? store.getUserById(actingAdminId) : undefined;
    if (!actingAdmin || actingAdmin.role !== 'admin' || actingAdmin.status === 'suspended') {
      return res.status(403).json({
        error: 'Unauthorized: active administrator privileges are required to delete user accounts.'
      });
    }

    if (targetUserId === actingAdminId) {
      return res.status(400).json({
        error: 'You cannot delete your own active administrator account from User Management.'
      });
    }

    const result = store.deleteUserAccount(targetUserId, {
      force: Boolean(req.body?.force),
      email: typeof req.body?.email === 'string' ? req.body.email : undefined
    });

    if (!result.success) {
      return res.status(409).json({
        error: result.error || 'Cannot delete user while active orders remain open.',
        activeOrderNumbers: result.activeOrderNumbers || []
      });
    }

    return res.json({
      success: true,
      deletedUserId: targetUserId,
      message: 'User account permanently deleted from platform and transaction logs anonymized.'
    });
  };

  app.post('/api/admin/users/:id/delete', handleAdminDeleteUser);
  app.delete('/api/admin/users/:id', handleAdminDeleteUser);

  // --- Advertisements, POP & Hot Deals ---
  const handleGetAds = (req: Request, res: Response) => {
    const farmerId = req.query.farmerId as string | undefined;
    const status = req.query.status as string | undefined;
    res.json(store.getAdRequests(farmerId, status));
  };
  app.get('/api/ads', handleGetAds);
  app.get('/api/ad-requests', handleGetAds);
  app.get('/api/advertisers', handleGetAds);
  app.get('/api/advertising', handleGetAds);
  app.get('/ads', handleGetAds);
  app.get('/ad-requests', handleGetAds);

  const handleGetHotDeals = (_req: Request, res: Response) => {
    res.json(store.getActiveHotDeals());
  };
  app.get('/api/ads/hot-deals', handleGetHotDeals);
  app.get('/api/ads/featured', handleGetHotDeals);
  app.get('/api/hot-deals', handleGetHotDeals);
  app.get('/hot-deals', handleGetHotDeals);

  app.get('/api/ads/:id', (req: Request, res: Response) => {
    const ad = store.getAdRequestById(req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad request not found' });
    res.json(ad);
  });
  app.get('/api/ad-requests/:id', (req: Request, res: Response) => {
    const ad = store.getAdRequestById(req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad request not found' });
    res.json(ad);
  });

  const handleCreateAd = (req: Request, res: Response) => {
    try {
      const {
        id,
        farmerId,
        farmerName,
        farmerAvatar,
        farmName,
        farmerEmail,
        farmerPhone,
        productId,
        productName,
        productImage,
        productPrice,
        productUnit,
        category,
        categoryName,
        dealHeadline,
        dealDescription,
        discountPercentage,
        specialPrice,
        discountText,
        days,
        durationDays,
        totalAmount,
        totalFee,
        proofOfPaymentUrl,
        proofOfPaymentFileName,
        paymentMethod,
        paymentReference,
        status
      } = req.body || {};

      const toFiniteNum = (val: unknown): number | undefined => {
        if (val === undefined || val === null || val === '') return undefined;
        const n = Number(val);
        return Number.isFinite(n) ? n : undefined;
      };

      const finalFarmerId = farmerId || (req as any).user?.id || 'farmer-1';
      const finalHeadline = (dealHeadline || '').trim() || (productName ? `Special Harvest Deal: ${productName}` : 'Fresh Harvest Special Promotion');
      const finalDays = toFiniteNum(days) || toFiniteNum(durationDays) || 7;

      const created = store.createAdRequest({
        id,
        farmerId: finalFarmerId,
        farmerName: farmerName || 'Farmer',
        farmerAvatar,
        farmName: farmName || 'Local Farm',
        farmerEmail,
        farmerPhone,
        productId,
        productName: productName || 'Harvest Produce',
        productImage,
        productPrice: toFiniteNum(productPrice),
        productUnit: productUnit || 'kg',
        category,
        categoryName,
        dealHeadline: finalHeadline,
        dealDescription: dealDescription || '',
        discountPercentage: toFiniteNum(discountPercentage),
        specialPrice: toFiniteNum(specialPrice),
        discountText,
        days: finalDays,
        durationDays: finalDays,
        totalAmount: toFiniteNum(totalAmount),
        totalFee: toFiniteNum(totalFee),
        proofOfPaymentUrl,
        proofOfPaymentFileName,
        paymentMethod: paymentMethod || 'ecocash',
        paymentReference: paymentReference || '',
        status: status || 'sent'
      });

      return res.status(201).json(created);
    } catch (err: any) {
      console.error('Error creating ad request:', err);
      return res.status(500).json({ error: err?.message || 'Failed to submit advertising request.' });
    }
  };
  app.post('/api/ads', handleCreateAd);
  app.post('/api/ad-requests', handleCreateAd);
  app.post('/api/advertising', handleCreateAd);
  app.post('/ads', handleCreateAd);
  app.post('/ad-requests', handleCreateAd);

  const handleUpdateAdStatus = (req: Request, res: Response) => {
    const { status, adminFeedback, reviewedBy } = req.body;
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }
    const updated = store.updateAdRequestStatus(req.params.id, status, adminFeedback, reviewedBy);
    if (!updated) return res.status(404).json({ error: 'Ad request not found' });
    res.json(updated);
  };
  app.put('/api/ads/:id/status', handleUpdateAdStatus);
  app.put('/api/ad-requests/:id/status', handleUpdateAdStatus);

  const handleDeleteAd = (req: Request, res: Response) => {
    const deleted = store.deleteAdRequest(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Ad request not found' });
    res.json({ success: true });
  };
  app.delete('/api/ads/:id', handleDeleteAd);
  app.delete('/api/ad-requests/:id', handleDeleteAd);

  // --- Statistics ---
  app.get('/api/stats/farmer/:id', (req: Request, res: Response) => {
    res.json(store.getFarmerStats(req.params.id));
  });

  app.get('/api/stats/admin', (_req: Request, res: Response) => {
    res.json(store.getAdminStats());
  });

  // --- FarmBridge Community Media Posts ---
  app.get('/api/posts', (req: Request, res: Response) => {
    const farmerId = req.query.farmerId as string | undefined;
    res.json(store.getMediaPosts(farmerId));
  });

  app.get('/api/posts/:id', (req: Request, res: Response) => {
    const post = store.getMediaPostById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    res.json(post);
  });

  app.post('/api/posts', (req: Request, res: Response) => {
    try {
      const {
        id,
        farmerId,
        farmerName,
        farmerAvatar,
        farmName,
        sellerRole,
        media,
        caption,
        description,
        productName,
        price,
        unit,
        hashtags,
        taggedProductId,
        taggedProductName,
        shareLocation,
        location
      } = req.body || {};

      const safeMedia = Array.isArray(media) ? media.filter((m: any) => m && typeof m.url === 'string' && m.url.trim()) : [];
      const cleanCaption = caption ? String(caption).trim() : '';

      if (!farmerId || (!cleanCaption && safeMedia.length === 0)) {
        return res.status(400).json({ error: 'Farmer ID and a caption or media attachment are required.' });
      }

      const farmer = store.getUserById(farmerId);
      const parsedPrice = price !== undefined && price !== null && price !== '' ? Number(price) : undefined;
      const cleanHashtags = Array.isArray(hashtags)
        ? hashtags.map((h: string) => String(h).replace(/^#/, '').trim()).filter(Boolean)
        : [];

      const created = store.createMediaPost({
        id,
        farmerId,
        farmerName: farmerName || farmer?.name || 'Local Farmer',
        farmerAvatar:
          farmerAvatar ||
          farmer?.avatar ||
          'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400',
        farmName: farmName || farmer?.farmerProfile?.farmName || `${farmerName || 'Local'}'s Farm`,
        sellerRole: sellerRole || farmer?.role || 'farmer',
        media: safeMedia,
        caption: cleanCaption || 'Farm Harvest Update',
        description: description ? String(description).trim() : undefined,
        productName: productName ? String(productName).trim() : undefined,
        price: parsedPrice !== undefined && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
        unit: unit ? String(unit).trim() : undefined,
        hashtags: cleanHashtags,
        taggedProductId: taggedProductId || undefined,
        taggedProductName: taggedProductName || undefined,
        shareLocation: Boolean(shareLocation),
        location: shareLocation
          ? location || (farmer?.location ? `${farmer.location.city}, ${farmer.location.province}` : undefined)
          : undefined
      });

      return res.status(201).json(created);
    } catch (err: any) {
      console.error('Error creating community post:', err);
      return res.status(500).json({ error: err?.message || 'Failed to publish post.' });
    }
  });

  app.put('/api/posts/:id', (req: Request, res: Response) => {
    const { farmerId, ...updates } = req.body || {};
    const result = store.updateMediaPost(req.params.id, farmerId, updates);
    if (result === null) {
      return res.status(403).json({ error: 'Only the farmer who created this post can edit it.' });
    }
    if (!result) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    res.json(result);
  });

  app.delete('/api/posts/:id', (req: Request, res: Response) => {
    const farmerId = (req.query.farmerId as string | undefined) || req.body?.farmerId;
    const result = store.deleteMediaPost(req.params.id, farmerId);
    if (result === 'forbidden') {
      return res.status(403).json({ error: 'Only the farmer who created this post can delete it.' });
    }
    if (result === 'not_found') {
      return res.status(404).json({ error: 'Post not found.' });
    }
    res.json({ success: true });
  });

  app.post('/api/posts/:id/like', (req: Request, res: Response) => {
    const { userId } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    const updated = store.toggleMediaPostLike(req.params.id, userId);
    if (!updated) return res.status(404).json({ error: 'Post not found' });
    res.json(updated);
  });

  app.post('/api/posts/:id/quote', (req: Request, res: Response) => {
    const { buyerId, buyerName } = req.body || {};
    const updated = store.recordMediaPostQuote(req.params.id, buyerId || 'guest', buyerName || 'Marketplace Buyer');
    if (!updated) return res.status(404).json({ error: 'Post not found' });
    res.json(updated);
  });

  // --- Buyer Product Requests ---
  app.get('/api/buyer-requests', (req: Request, res: Response) => {
    const { buyerId, category, location, status } = req.query;
    res.json(
      store.getBuyerRequests({
        buyerId: buyerId as string | undefined,
        category: category as string | undefined,
        location: location as string | undefined,
        status: status as string | undefined
      })
    );
  });

  app.get('/api/buyer-requests/:id', (req: Request, res: Response) => {
    const item = store.getBuyerRequestById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Buyer request not found' });
    res.json(item);
  });

  app.post('/api/buyer-requests', (req: Request, res: Response) => {
    try {
      const {
        id,
        buyerId,
        buyerName,
        buyerAvatar,
        buyerPhone,
        productName,
        category,
        categoryName,
        description,
        quantityRequired,
        preferredPrice,
        budgetCurrency,
        budgetNotes,
        location,
        requiredDate,
        notes,
        referenceImages
      } = req.body || {};

      if (!buyerId || !productName || !quantityRequired || !location) {
        return res.status(400).json({
          error: 'Buyer ID, product name, quantity required, and preferred location are required.'
        });
      }

      const buyer = store.getUserById(buyerId);
      const parsedPrice =
        preferredPrice !== undefined && preferredPrice !== null && preferredPrice !== ''
          ? Number(preferredPrice)
          : undefined;

      const created = store.createBuyerRequest({
        id,
        buyerId,
        buyerName: buyerName || buyer?.name || 'Marketplace Buyer',
        buyerAvatar: buyerAvatar || buyer?.avatar,
        buyerPhone: buyerPhone || buyer?.phone,
        productName: String(productName).trim(),
        category: category || 'cat-other',
        categoryName: categoryName || 'Other Farm Produce',
        description: description ? String(description).trim() : '',
        quantityRequired: String(quantityRequired).trim(),
        preferredPrice: parsedPrice !== undefined && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
        budgetCurrency: budgetCurrency || 'USD',
        budgetNotes: budgetNotes ? String(budgetNotes).trim() : undefined,
        location: String(location).trim(),
        requiredDate: requiredDate || undefined,
        notes: notes ? String(notes).trim() : undefined,
        referenceImages: Array.isArray(referenceImages) ? referenceImages : undefined
      });

      return res.status(201).json(created);
    } catch (err: any) {
      console.error('Error creating buyer request:', err);
      return res.status(500).json({ error: err?.message || 'Failed to create buyer request.' });
    }
  });

  app.put('/api/buyer-requests/:id', (req: Request, res: Response) => {
    const { buyerId, ...updates } = req.body || {};
    const result = store.updateBuyerRequest(req.params.id, buyerId, updates);
    if (result === null) {
      return res.status(403).json({ error: 'Only the buyer who created this request can edit it.' });
    }
    if (!result) return res.status(404).json({ error: 'Buyer request not found' });
    res.json(result);
  });

  app.put('/api/buyer-requests/:id/status', (req: Request, res: Response) => {
    const { status, buyerId } = req.body || {};
    if (!status) return res.status(400).json({ error: 'Status is required' });
    const result = store.updateBuyerRequestStatus(req.params.id, status, buyerId);
    if (result === null) {
      return res.status(403).json({ error: 'Only the buyer who created this request can change its status.' });
    }
    if (!result) return res.status(404).json({ error: 'Buyer request not found' });
    res.json(result);
  });

  app.post('/api/buyer-requests/:id/respond', (req: Request, res: Response) => {
    const { farmerId, farmerName } = req.body || {};
    if (!farmerId) return res.status(400).json({ error: 'farmerId is required' });
    const result = store.markBuyerRequestResponded(req.params.id, farmerId, farmerName);
    if (result === 'closed') {
      return res.status(409).json({ error: 'This request has already been marked Handled or Cancelled.' });
    }
    if (!result) return res.status(404).json({ error: 'Buyer request not found' });
    res.json(result);
  });

  app.delete('/api/buyer-requests/:id', (req: Request, res: Response) => {
    const buyerId = (req.query.buyerId as string | undefined) || req.body?.buyerId;
    const result = store.deleteBuyerRequest(req.params.id, buyerId);
    if (result === 'forbidden') {
      return res.status(403).json({ error: 'Only the creator buyer can remove this request.' });
    }
    if (result === 'not_found') return res.status(404).json({ error: 'Buyer request not found' });
    res.json({ success: true });
  });

  // --- Push Notifications (FCM-Ready) ---
  app.get('/api/push/status', (req: Request, res: Response) => {
    const userId = (req.query.userId as string | undefined)?.trim();
    return res.json(pushService.getStatus(userId));
  });

  app.post('/api/push/register', (req: Request, res: Response) => {
    const { userId, token, platform, provider, enabled } = req.body || {};
    if (!userId || !token) {
      return res.status(400).json({ error: 'userId and device push token are required.' });
    }
    const record = pushService.registerSubscription({
      userId: String(userId),
      token: String(token),
      platform: platform === 'android' || platform === 'ios' ? platform : 'web',
      provider,
      enabled,
      userAgent: req.headers['user-agent']
    });
    return res.status(201).json(record);
  });

  app.post('/api/push/unregister', (req: Request, res: Response) => {
    const { userId, token } = req.body || {};
    if (!userId) {
      return res.status(400).json({ error: 'userId is required.' });
    }
    const result = pushService.unregisterSubscription(String(userId), token ? String(token) : undefined);
    return res.json(result);
  });

  app.post('/api/push/dispatch', async (req: Request, res: Response) => {
    const { userId, title, body, type, link, data } = req.body || {};
    if (!userId || !title || !body) {
      return res.status(400).json({ error: 'userId, title, and body are required.' });
    }
    const record = await pushService.dispatchPushToUser({
      userId: String(userId),
      title: String(title),
      body: String(body),
      type: type === 'message' || type === 'system' ? type : 'order',
      link: link ? String(link) : '/#orders',
      data: data && typeof data === 'object' ? data : undefined
    });
    return res.json(record);
  });

  // --- TARIRO AI Agricultural Assistant & Knowledge Library ---
  app.post('/api/tariro/chat', async (req: Request, res: Response) => {
    try {
      const { message, history, language, userId, userRole } = req.body || {};
      const isDemoSandbox = Boolean((req as any).isDemoSandbox);
      const result = await tariroService.chat({
        message,
        history,
        language,
        userId: isDemoSandbox ? undefined : userId,
        userRole: isDemoSandbox ? 'buyer' : userRole,
        skipAnalytics: isDemoSandbox,
        skipLiveMarketplace: isDemoSandbox
      });
      return res.type('application/json').json(result);
    } catch (err: any) {
      const rawStatus = Number(err?.status) || 500;
      const interceptedCodes = new Set([401, 403, 502, 503, 504]);
      const safeStatus = interceptedCodes.has(rawStatus) ? 500 : rawStatus;
      return res.status(safeStatus).type('application/json').json({
        error: err?.message || 'TARIRO could not generate a response right now.',
        code: err?.code || 'TARIRO_UNAVAILABLE'
      });
    }
  });

  app.get('/api/tariro/knowledge', (_req: Request, res: Response) => {
    return res.type('application/json').json(tariroService.listKnowledgeDocuments());
  });

  app.get('/api/tariro/knowledge/:id', (req: Request, res: Response) => {
    const doc = tariroService.getKnowledgeDocumentById(req.params.id);
    if (!doc) return res.status(404).type('application/json').json({ error: 'Knowledge entry not found.' });
    return res.type('application/json').json(doc);
  });

  app.post('/api/tariro/knowledge', async (req: Request, res: Response) => {
    try {
      const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
      const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
      if (!actingAdmin) {
        return res.status(403).type('application/json').json({ error: 'Unauthorized: active administrator privileges are required.' });
      }
      const {
        title,
        question,
        alternativeQuestions,
        category,
        language,
        tags,
        followUpQuestions,
        sourceOrganization,
        sourceReference,
        reviewedAt,
        reviewedBy,
        reviewStatus,
        content,
        fileBase64,
        fileName,
        mimeType
      } = req.body || {};
      const fileBuffer =
        typeof fileBase64 === 'string' && fileBase64.trim()
          ? Buffer.from(fileBase64.replace(/^data:[^;]+;base64,/, ''), 'base64')
          : undefined;

      const created = await tariroService.addKnowledgeDocument({
        title: String(title || fileName || 'Agricultural Extension Guide'),
        question: typeof question === 'string' ? question : undefined,
        alternativeQuestions: Array.isArray(alternativeQuestions) ? alternativeQuestions : undefined,
        category: String(category || 'Crop Production'),
        language: language || 'en',
        tags: Array.isArray(tags) ? tags : [],
        followUpQuestions: Array.isArray(followUpQuestions) ? followUpQuestions : [],
        sourceOrganization: typeof sourceOrganization === 'string' ? sourceOrganization : undefined,
        sourceReference: typeof sourceReference === 'string' ? sourceReference : undefined,
        reviewedAt: typeof reviewedAt === 'string' ? reviewedAt : undefined,
        reviewedBy: typeof reviewedBy === 'string' ? reviewedBy : actingAdmin.name,
        reviewStatus: reviewStatus || 'verified',
        uploadedBy: actingAdmin.name || actingAdmin.id,
        rawText: typeof content === 'string' ? content : undefined,
        fileBuffer,
        fileName,
        mimeType
      });
      return res.status(201).type('application/json').json(created);
    } catch (err: any) {
      return res.status(400).type('application/json').json({ error: err?.message || 'Could not add knowledge document.' });
    }
  });

  app.put('/api/tariro/knowledge/:id', async (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
    const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
    if (!actingAdmin) {
      return res.status(403).type('application/json').json({ error: 'Unauthorized: active administrator privileges are required.' });
    }
    const {
      title,
      question,
      alternativeQuestions,
      category,
      language,
      tags,
      followUpQuestions,
      sourceOrganization,
      sourceReference,
      reviewedAt,
      reviewedBy,
      reviewStatus,
      content,
      active
    } = req.body || {};
    const updated = tariroService.updateKnowledgeDocument(req.params.id, {
      title,
      question,
      alternativeQuestions: Array.isArray(alternativeQuestions) ? alternativeQuestions : undefined,
      category,
      language,
      tags: Array.isArray(tags) ? tags : undefined,
      followUpQuestions: Array.isArray(followUpQuestions) ? followUpQuestions : undefined,
      sourceOrganization,
      sourceReference,
      reviewedAt,
      reviewedBy: reviewedBy || actingAdmin.name,
      reviewStatus,
      content,
      active
    });
    if (!updated) return res.status(404).type('application/json').json({ error: 'Knowledge document not found.' });
    return res.type('application/json').json(updated);
  });

  app.patch('/api/tariro/knowledge/:id', async (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
    const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
    if (!actingAdmin) {
      return res.status(403).type('application/json').json({ error: 'Unauthorized: active administrator privileges are required.' });
    }
    const updated = tariroService.toggleKnowledgeDocument(req.params.id, Boolean(req.body?.active));
    if (!updated) return res.status(404).type('application/json').json({ error: 'Knowledge document not found.' });
    return res.type('application/json').json(updated);
  });

  app.delete('/api/tariro/knowledge/:id', async (req: Request, res: Response) => {
    const actingAdminId = (
      extractAuthUserId(req) ||
      String(req.query.actingAdminId || req.body?.actingAdminId || '').trim()
    );
    const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
    if (!actingAdmin) {
      return res.status(403).json({ error: 'Unauthorized: active administrator privileges are required.' });
    }
    const ok = tariroService.deleteKnowledgeDocument(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Knowledge document not found.' });
    return res.json({ success: true });
  });

  app.post('/api/tariro/feedback', (req: Request, res: Response) => {
    const { interactionId, userId, userRole, question, answerSnippet, rating, comment, language } = req.body || {};
    if (!interactionId || (rating !== 'helpful' && rating !== 'not_helpful')) {
      return res.status(400).json({ error: 'interactionId and valid rating (helpful | not_helpful) are required.' });
    }
    const entry = tariroService.recordFeedback({
      interactionId: String(interactionId),
      userId,
      userRole,
      question: String(question || ''),
      answerSnippet: String(answerSnippet || ''),
      rating,
      comment,
      language
    });
    return res.status(201).json(entry);
  });

  app.get('/api/tariro/analytics', async (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || String(req.query.actingAdminId || '')).trim();
    const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
    if (!actingAdmin) {
      return res.status(403).json({ error: 'Unauthorized: active administrator privileges are required.' });
    }
    return res.json(tariroService.getAnalyticsSummary());
  });

  app.patch('/api/tariro/unanswered/:id', async (req: Request, res: Response) => {
    const actingAdminId = (extractAuthUserId(req) || req.body?.actingAdminId || '').trim();
    const actingAdmin = await tariroService.verifyAdminActor(actingAdminId);
    if (!actingAdmin) {
      return res.status(403).json({ error: 'Unauthorized: active administrator privileges are required.' });
    }
    const { status, adminNotes, resolvedDocId } = req.body || {};
    const updated = tariroService.resolveUnansweredQuestion(
      req.params.id,
      status === 'open' ? 'open' : 'resolved',
      adminNotes,
      resolvedDocId
    );
    if (!updated) return res.status(404).json({ error: 'Unanswered question record not found.' });
    return res.json(updated);
  });

  // Catch-all for unknown /api/* routes so HTML SPA fallbacks are never returned to JSON clients
  app.use('/api', (req: Request, res: Response) => {
    return res.status(404).type('application/json').json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'API_ROUTE_NOT_FOUND'
    });
  });

  // --- Vite Middleware & SPA Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriConnect Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AgriConnect server:', err);
  process.exit(1);
});
