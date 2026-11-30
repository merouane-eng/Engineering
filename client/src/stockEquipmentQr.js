import qrcode from "qrcode-generator";

export function qrMatrix(value) {
  const matrix = qrcode(0, "M");
  matrix.addData(value, "Byte");
  matrix.make();
  const modules = matrix.getModuleCount();
  const runs = [];
  for (let row = 0; row < modules; row++) {
    let start = -1;
    for (let column = 0; column <= modules; column++) {
      if (column < modules && matrix.isDark(row, column)) {
        if (start < 0) start = column;
      } else if (start >= 0) {
        runs.push([start + 4, row + 4, column - start]);
        start = -1;
      }
    }
  }
  const path = runs.map(([x, y, width]) => `M${x} ${y}h${width}v1h-${width}z`).join("");
  return {path, runs, size: modules + 8};
}
