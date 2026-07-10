import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

// Extrai o texto do relatório do relógio de ponto (PDF) inteiramente no
// navegador, para depois virar entrada de parseRelogioPdf.js. O arquivo
// nunca sai da máquina do master — nenhuma parte dele é enviada a um
// servidor, e o ArrayBuffer é descartado assim que a extração termina
// (ver ImportarRelogio.jsx), então nada do PDF fica retido depois disso.
export async function extrairTextoPdf(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    // Copiados de node_modules/pdfjs-dist para public/pdfjs — necessários
    // para relatórios que usam fontes padrão (não embutidas no PDF).
    standardFontDataUrl: `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`,
    cMapUrl: `${import.meta.env.BASE_URL}pdfjs/cmaps/`,
    cMapPacked: true,
  });
  const documento = await loadingTask.promise;
  const linhas = [];

  for (let numeroPagina = 1; numeroPagina <= documento.numPages; numeroPagina++) {
    const pagina = await documento.getPage(numeroPagina);
    const textContent = await pagina.getTextContent();

    let linhaAtual = "";
    let ultimoY = null;
    for (const item of textContent.items) {
      const y = item.transform[5];
      if (ultimoY !== null && Math.abs(y - ultimoY) > 1) {
        linhas.push(linhaAtual);
        linhaAtual = item.str;
      } else {
        linhaAtual += (linhaAtual ? " " : "") + item.str;
      }
      ultimoY = y;
    }
    if (linhaAtual) linhas.push(linhaAtual);
  }

  await loadingTask.destroy();
  return linhas.join("\n");
}
