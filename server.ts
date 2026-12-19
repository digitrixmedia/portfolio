import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, '.uploads');
const ALLOWED_FOLDERS = new Set(['thumbnails', 'images', 'videos', 'gallery', 'profile']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
const BLOCKED_EMAIL = 'skylarkgroupindia@gmail.com';
const PRIMARY_ADMIN_EMAIL = 'digitrixmedia.agency@gmail.com';

for (const folder of ALLOWED_FOLDERS) {
  fs.mkdirSync(path.join(UPLOADS_DIR, folder), { recursive: true });
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const raw = fs.readFileSync(path.join(ROOT_DIR, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name || 'media');
  return base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120) || 'file';
}

async function verifyAdminToken(authHeader?: string): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  const cfg = loadFirebaseConfig();
  if (!cfg.apiKey) return null;

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) return null;

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = lookupData.users?.[0];
  if (!user || !user.localId || !user.email || !user.emailVerified) return null;

  const normalizedEmail = user.email.toLowerCase();
  if (normalizedEmail === BLOCKED_EMAIL) return null;
  if (normalizedEmail === PRIMARY_ADMIN_EMAIL) {
    return { uid: user.localId, email: normalizedEmail };
  }

  // Fallback check against Firestore /admins/{uid} document using the caller's token
  if (cfg.projectId) {
    const dbId = cfg.firestoreDatabaseId || '(default)';
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.localId)}`;
    const adminDocRes = await fetch(fsUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (adminDocRes.ok) {
      const docJson = (await adminDocRes.json()) as {
        fields?: { role?: { stringValue?: string } };
      };
      if (docJson.fields?.role?.stringValue === 'admin') {
        return { uid: user.localId, email: normalizedEmail };
      }
    }
  }

  return null;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  // Serve uploaded images and videos with byte-range streaming support for video playback
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      acceptRanges: true,
      maxAge: '7d',
      fallthrough: false,
    })
  );

  // Error handler when /uploads file doesn't exist
  app.use('/uploads', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Media file not found.' });
  });

  // Upload image or video directly from Admin Panel (works without Storage console rules)
  app.post('/api/media/upload', async (req: Request, res: Response) => {
    try {
      const adminUser = await verifyAdminToken(req.headers.authorization);
      if (!adminUser) {
        res.status(403).json({ error: 'Administrator authorization required to upload media.' });
        return;
      }

      const rawFolder = String(req.headers['x-folder'] || 'images').toLowerCase();
      const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'images';
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload'));
      const safeName = sanitizeFileName(rawName);

      const isVideo = contentType.startsWith('video/');
      const isImage = contentType.startsWith('image/');
      if (!isVideo && !isImage) {
        res.status(400).json({ error: 'Unsupported media format. Only image and video files are allowed.' });
        return;
      }

      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      const uniqueName = `${Date.now()}_${safeName}`;
      const targetPath = path.join(UPLOADS_DIR, folder, uniqueName);
      const storagePath = `local/${folder}/${uniqueName}`;
      const url = `/uploads/${folder}/${uniqueName}`;

      let bytesWritten = 0;
      let aborted = false;
      const writeStream = fs.createWriteStream(targetPath);

      const cleanupFile = () => {
        writeStream.destroy();
        fs.unlink(targetPath, () => {});
      };

      req.on('data', (chunk: Buffer) => {
        if (aborted) return;
        bytesWritten += chunk.length;
        if (bytesWritten > maxBytes) {
          aborted = true;
          cleanupFile();
          res.status(413).json({
            error: isVideo
              ? 'Video exceeds maximum allowed size of 150MB.'
              : 'Image exceeds maximum allowed size of 15MB.',
          });
          req.destroy();
          return;
        }
        writeStream.write(chunk);
      });

      req.on('end', () => {
        if (aborted) return;
        writeStream.end(() => {
          res.json({
            url,
            storagePath,
            size: bytesWritten,
            contentType,
          });
        });
      });

      req.on('error', () => {
        if (aborted) return;
        aborted = true;
        cleanupFile();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Upload stream interrupted.' });
        }
      });
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process media upload.',
        });
      }
    }
  });

  // Delete locally uploaded media asset
  app.delete('/api/media/delete', express.json(), async (req: Request, res: Response) => {
    try {
      const adminUser = await verifyAdminToken(req.headers.authorization);
      if (!adminUser) {
        res.status(403).json({ error: 'Administrator authorization required.' });
        return;
      }

      const storagePath = String(req.body?.storagePath || '');
      if (!storagePath.startsWith('local/')) {
        res.status(400).json({ error: 'Invalid local media path.' });
        return;
      }

      const relPath = storagePath.slice('local/'.length);
      const resolved = path.resolve(UPLOADS_DIR, relPath);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid media path.' });
        return;
      }

      if (fs.existsSync(resolved)) {
        await fs.promises.unlink(resolved);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete local media file.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
