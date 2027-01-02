/**
 * Devocional AMI · fonte Poppins (02/01/2027).
 *
 * O visual do AMI pede Poppins; o resto do app segue na Gotham. Os quatro
 * arquivos vão dentro da atualização (OTA) e só são carregados quando a pessoa
 * abre uma tela do AMI, para não pesar a abertura do app. Enquanto não
 * carregam (ou se falharem), o texto sai na Gotham: nada fica em branco.
 */
import * as Font from "expo-font";

const MAPA = {
  "Poppins-Regular": require("../assets/fonts/Poppins-Regular.ttf"),
  "Poppins-Medium": require("../assets/fonts/Poppins-Medium.ttf"),
  "Poppins-SemiBold": require("../assets/fonts/Poppins-SemiBold.ttf"),
  "Poppins-Bold": require("../assets/fonts/Poppins-Bold.ttf"),
} as const;

let pronta = false, pedindo = false;
const ouvintes = new Set<() => void>();

export function fonteAmiPronta(): boolean { return pronta; }

export function assinarFonteAmi(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  if (!pronta && !pedindo) {
    pedindo = true;
    Font.loadAsync(MAPA)
      .then(() => { pronta = true; ouvintes.forEach((o) => o()); })
      .catch(() => { pedindo = false; });
  }
  return () => { ouvintes.delete(ouvinte); };
}
