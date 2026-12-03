import { Image } from 'react-native';
import { Skia, ImageFormat, TextAlign, PaintStyle } from '@shopify/react-native-skia';
import * as FileSystem from 'expo-file-system/legacy';
import type { ConvitePlano } from './devocionalPlanoLink';

/** Convite ao plano completo, em 9:16; não reproduz conteúdo de um único dia. */
export async function gerarImagemPlano(plano: ConvitePlano): Promise<string> {
  const provider = Skia.TypefaceFontProvider.Make();
  for (const [familia, asset] of [
    ['Marca', require('../assets/fonts/iBrand.otf')],
    ['Texto', require('../assets/fonts/Gotham-Book.otf')],
  ] as const) {
    const data = await Skia.Data.fromURI(Image.resolveAssetSource(asset).uri);
    const face = Skia.Typeface.MakeFreeTypeFaceFromData(data);
    if (!face) throw new Error('Fonte indisponível');
    provider.registerFont(face, familia);
  }
  const surface = Skia.Surface.MakeOffscreen(1080, 1920);
  if (!surface || !FileSystem.cacheDirectory) throw new Error('Imagem indisponível');
  try {
    const canvas = surface.getCanvas();
    canvas.clear(Skia.Color('#0B1F26'));
    const paint = Skia.Paint();
    paint.setAntiAlias(true); paint.setColor(Skia.Color('#254D57'));
    canvas.drawCircle(940, 130, 550, paint);
    paint.setStyle(PaintStyle.Stroke); paint.setStrokeWidth(2); paint.setColor(Skia.Color('#70A8B0'));
    canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(55, 55, 970, 1810), 28, 28), paint);
    function texto(value: string, y: number, size: number, familia: string, altura: number, color = '#F4F8F9') {
      let p;
      do {
        const builder = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Center, maxLines: 6, ellipsis: '…' }, provider);
        builder.pushStyle({ color: Skia.Color(color), fontSize: size, fontFamilies: [familia] });
        builder.addText(value);
        p = builder.build(); p.layout(840); size -= 2;
      } while (p.getHeight() > altura && size >= 24);
      p.paint(canvas, 120, y);
    }
    texto('cbrio', 160, 100, 'Marca', 160);
    texto('UM CONVITE PARA\nLER A PALAVRA', 440, 32, 'Texto', 130, '#A7CDD0');
    texto(plano.titulo.trim(), 650, 112, 'Marca', 440);
    texto('Vamos ler\njuntos?', 1160, 80, 'Marca', 230);
    texto('O plano completo está no app CBRio.\nUma leitura por dia, no seu ritmo.', 1450, 34, 'Texto', 200, '#D5E4E6');
    texto('ABRA O LINK DESTE STORY', 1710, 27, 'Texto', 90, '#A7CDD0');
    const imagem = surface.makeImageSnapshot();
    try {
      const uri = `${FileSystem.cacheDirectory}convite-plano-${Date.now()}.png`;
      await FileSystem.writeAsStringAsync(uri, imagem.encodeToBase64(ImageFormat.PNG, 100), { encoding: FileSystem.EncodingType.Base64 });
      return uri;
    } finally { imagem.dispose(); }
  } finally { surface.dispose(); }
}
