// Haqiqiy 4K foto: joriy kadr 3840×2160 da qaytadan chiziladi (kattalashtirilmaydi) va PNG bo'lib yuklanadi.
export const W4 = 3840;
export const H4 = 2160;

export async function foto4k({ gfx, camera, postfx }) {
  const { renderer } = gfx;
  const max = renderer.capabilities.maxTextureSize;
  if (max < W4) throw new Error("Bu qurilma 4K o'lchamni qo'llamaydi");
  const [aspect, fov] = [camera.aspect, camera.fov];
  let blob;
  try {
    // tik ekranda ham kadr eni 16:9 bo'ladi, vertikal ko'rish burchagi saqlanadi
    camera.aspect = W4 / H4;
    if (aspect < 1) camera.fov = Math.min(fov, 50);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(1);
    renderer.setSize(W4, H4, false);
    postfx.setSize(W4, H4);
    postfx.render(0);
    postfx.render(0);
    // chizilgan zahoti ko'chiramiz: preserveDrawingBuffer shart emas
    const c = document.createElement('canvas');
    c.width = W4;
    c.height = H4;
    c.getContext('2d').drawImage(renderer.domElement, 0, 0);
    blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  } finally {
    camera.aspect = aspect;
    camera.fov = fov;
    gfx.resize();
  }
  if (!blob) throw new Error("Foto uchun xotira yetmadi");
  return { blob, w: W4, h: H4 };
}

export function yukla(blob, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
