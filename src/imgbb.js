export async function uploadToImgBB(env, file) {
  const key = env.IMGBB_API_KEY;
  if (!key) return { success: false, error: 'ImgBB API key not configured' };

  const fd = new FormData();
  fd.append('image', file, file.name || 'image');

  // No expiration parameter: permanent image storage
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    body: fd
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return {
      success: false,
      error: data?.error?.message || `ImgBB error ${res.status}`
    };
  }
  return { success: true, data: data.data };
}
