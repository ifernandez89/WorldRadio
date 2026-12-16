// Local audio file parsing & playlist helpers (PC + Android microSD)

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'flac',
  'ogg',
  'opus',
  'wav',
  'm4a',
  'aac',
  'weba',
  'webm',
  'mp4',
  'aiff',
  'aif',
]);

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function isAudioFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('audio/')) return true;
  const ext = getFileExtension(file.name);
  return AUDIO_EXTENSIONS.has(ext);
}

export function getFileExtension(filename) {
  const name = String(filename || '');
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes) {
  const b = Number(bytes || 0);
  if (b <= 0) return '';
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function parseTrackMetadata(file) {
  const rawName = String(file.name || 'Pista sin título');
  const ext = getFileExtension(rawName);
  const base = ext ? rawName.slice(0, -(ext.length + 1)) : rawName;

  // Strip common leading track numbers like "01 - ", "01. ", "01_"
  const cleaned = base.replace(/^\s*\d{1,3}[\s._-]+/, '').replace(/_/g, ' ').trim() || base;

  // Split "Artist - Title" if present
  let artist = '';
  let title = cleaned;
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < cleaned.length - 3) {
    artist = cleaned.slice(0, dashIdx).trim();
    title = cleaned.slice(dashIdx + 3).trim();
  }

  // Extract parent folder name if loaded via directory picker
  let folder = '';
  if (file.webkitRelativePath) {
    const parts = file.webkitRelativePath.split('/').filter(Boolean);
    if (parts.length >= 2) {
      folder = parts[parts.length - 2];
    }
  }

  return {
    title,
    artist: artist || folder || 'Archivo local',
    folder,
    codec: (ext || 'AUDIO').toUpperCase(),
  };
}

export function createLocalTracks(fileList, existingTracks = []) {
  const existingKeys = new Set(existingTracks.map((t) => t.fileKey));
  const files = Array.from(fileList || []).filter(isAudioFile);

  files.sort((a, b) => {
    const pathA = a.webkitRelativePath || a.name;
    const pathB = b.webkitRelativePath || b.name;
    return naturalCollator.compare(pathA, pathB);
  });

  const added = [];
  for (const file of files) {
    const fileKey = `${file.name}|${file.size}|${file.lastModified}`;
    if (existingKeys.has(fileKey)) continue;
    existingKeys.add(fileKey);

    const meta = parseTrackMetadata(file);
    added.push({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileKey,
      isLocal: true,
      file,
      objectUrl: URL.createObjectURL(file),
      name: meta.title,
      artist: meta.artist,
      folder: meta.folder,
      codec: meta.codec,
      size: file.size || 0,
      duration: 0,
    });
  }

  return added;
}

export function revokeLocalTrack(track) {
  if (track?.objectUrl) {
    try {
      URL.revokeObjectURL(track.objectUrl);
    } catch {
      // ignore
    }
  }
}
