import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { storage, auth, isFirebaseConfigured } from './firebase';
import { createMediaAssetRecord } from './firestore-service';
import { MediaAsset } from '../types/portfolio';

export type StorageFolder = 'thumbnails' | 'images' | 'videos' | 'gallery' | 'profile';

export interface UploadResult {
  url: string;
  storagePath: string;
  mediaAsset: MediaAsset;
}

let firebaseStorageUnavailable = false;

function sanitizeFileName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
}

function shouldFallbackToServerUpload(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const code = (error as { code?: string } | null)?.code?.toLowerCase() || '';
  return (
    code.includes('storage/unauthorized') ||
    code.includes('storage/unknown') ||
    code.includes('storage/unauthenticated') ||
    code.includes('storage/retry-limit-exceeded') ||
    code.includes('storage/bucket-not-found') ||
    msg.includes('permission') ||
    msg.includes('unauthorized') ||
    msg.includes('403') ||
    msg.includes('cors') ||
    msg.includes('network')
  );
}

async function uploadToFirebaseStorage(
  file: File,
  folder: StorageFolder,
  onProgress?: (percent: number) => void
): Promise<{ url: string; storagePath: string }> {
  if (!storage) {
    throw new Error('Firebase Storage is not configured.');
  }

  const safeName = sanitizeFileName(file.name);
  const uniqueName = `${Date.now()}_${safeName}`;
  const storagePath = `portfolio/${folder}/${uniqueName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<{ url: string; storagePath: string }>((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = Math.round(
          (snapshot.bytesTransferred / Math.max(snapshot.totalBytes, 1)) * 100
        );
        if (onProgress) onProgress(progress);
      },
      (error) => {
        reject(error);
      },
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve({ url, storagePath });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

async function uploadToAppServer(
  file: File,
  folder: StorageFolder,
  idToken: string,
  onProgress?: (percent: number) => void
): Promise<{ url: string; storagePath: string }> {
  return new Promise<{ url: string; storagePath: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('x-folder', folder);
    xhr.setRequestHeader('x-file-name', encodeURIComponent(sanitizeFileName(file.name)));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / Math.max(event.total, 1)) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          storagePath?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && data.url && data.storagePath) {
          resolve({ url: data.url, storagePath: data.storagePath });
        } else {
          reject(new Error(data.error || `Server upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Server upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media to server.'));
    };

    xhr.send(file);
  });
}

/**
 * Uploads an image or video file from the Admin Panel and records its metadata
 * in Firestore's `media` collection. Automatically falls back to the built-in
 * Express `/api/media/upload` endpoint if Firebase Storage rules are not enabled
 * in the Firebase Console.
 */
export async function uploadPortfolioMedia(
  file: File,
  folder: StorageFolder,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to upload media. Please sign in as admin.');
  }

  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  if (!isVideo && !isImage) {
    throw new Error('Unsupported file format. Please upload an image or video file.');
  }

  if (isImage && file.size > 15 * 1024 * 1024) {
    throw new Error('Image exceeds maximum allowed size of 15MB.');
  }

  if (isVideo && file.size > 150 * 1024 * 1024) {
    throw new Error('Video exceeds maximum allowed size of 150MB.');
  }

  let uploaded: { url: string; storagePath: string } | null = null;

  if (isFirebaseConfigured && storage && !firebaseStorageUnavailable) {
    try {
      uploaded = await uploadToFirebaseStorage(file, folder, onProgress);
    } catch (storageErr) {
      if (shouldFallbackToServerUpload(storageErr)) {
        firebaseStorageUnavailable = true;
      } else {
        throw new Error(
          storageErr instanceof Error
            ? storageErr.message
            : 'Upload failed. Verify admin permissions and file size.'
        );
      }
    }
  }

  if (!uploaded) {
    const idToken = await currentUser.getIdToken();
    uploaded = await uploadToAppServer(file, folder, idToken, onProgress);
  }

  const mediaAsset = await createMediaAssetRecord({
    name: file.name.slice(0, 256),
    storagePath: uploaded.storagePath,
    url: uploaded.url,
    mediaType: isVideo ? 'video' : 'image',
    contentType: file.type || 'application/octet-stream',
    size: file.size,
    uploadedBy: currentUser.uid,
  });

  return {
    url: uploaded.url,
    storagePath: uploaded.storagePath,
    mediaAsset,
  };
}

/**
 * Deletes an uploaded media file given its storagePath (Firebase Storage or local server).
 */
export async function deleteStorageFileByPath(storagePath: string): Promise<void> {
  if (!storagePath) return;

  if (storagePath.startsWith('local/')) {
    try {
      const idToken = await auth?.currentUser?.getIdToken();
      if (!idToken) return;
      await fetch('/api/media/delete', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ storagePath }),
      });
    } catch (err) {
      console.warn('Local media delete notice:', err);
    }
    return;
  }

  if (!storage) return;
  try {
    const fileRef = ref(storage, storagePath);
    await deleteObject(fileRef);
  } catch (err) {
    console.warn('Storage delete notice:', err);
  }
}

/**
 * Extracts a Firebase Storage or local upload path from a URL and deletes it.
 */
export async function deleteStorageFileByUrl(url?: string): Promise<void> {
  if (!url) return;

  if (url.startsWith('/uploads/')) {
    const rel = url.slice('/uploads/'.length).split('?')[0];
    if (rel) {
      await deleteStorageFileByPath(`local/${rel}`);
    }
    return;
  }

  if (!storage || !url.includes('firebasestorage.googleapis.com')) return;

  try {
    const match = url.match(/\/o\/([^?]+)/);
    if (match && match[1]) {
      const decodedPath = decodeURIComponent(match[1]);
      if (decodedPath.startsWith('portfolio/')) {
        await deleteStorageFileByPath(decodedPath);
      }
    }
  } catch (err) {
    console.warn('Could not clean up storage URL:', err);
  }
}
