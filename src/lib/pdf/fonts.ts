import { Font } from "@react-pdf/renderer";

// Fuentes de los PDF (informe de mantenimiento, cotizaciones).
//
// Respaldo determinista: el TTF de la marca (src/app/fonts/Manrope.ttf) es una fuente VARIABLE (eje wght 200–800,
// instancia por defecto 200). @react-pdf/renderer (fontkit) la acepta sin lanzar error, pero no selecciona instancias
// de una fuente variable: registrada con pesos 400 y 700, todo el texto sale en ExtraLight 200 y los titulares no se
// distinguen del cuerpo. Por eso no se registra Manrope y los PDF usan Helvetica, que trae regular y negrita
// incorporadas y no depende de archivos en disco. Si el proyecto incorpora TTF estáticos de Manrope (Regular y Bold),
// basta registrarlos aquí con Font.register y cambiar pdfFontFamily a "Manrope".
export const pdfFontFamily = "Helvetica";

let registered = false;

/** Configuración global de fuentes de los PDF; idempotente. */
export function registerPdfFonts(): void {
  if (registered) return;
  // Sin guiones automáticos: las palabras largas (números de orden, códigos) no se parten.
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}
