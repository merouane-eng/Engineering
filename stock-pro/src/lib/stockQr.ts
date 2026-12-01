import createQrCode from "qrcode-generator";

export function stockQrImage(value: string, scale = 5) {
  const qrCode = createQrCode(0, "M");
  qrCode.addData(value, "Byte");
  qrCode.make();
  return qrCode.createDataURL(scale, scale * 4);
}

export function equipmentLink(equipmentId: string) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set("equipment", equipmentId);
  return url.href;
}
