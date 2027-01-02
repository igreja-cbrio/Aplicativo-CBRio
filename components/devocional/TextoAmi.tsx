import { createContext, forwardRef, useContext, useSyncExternalStore } from "react";
import { StyleSheet, type Text as NativeText, type TextProps } from "react-native";
import { Text as TextoDoApp } from "@/components/ui/Typography";
import { assinarFonteAmi, fonteAmiPronta } from "@/lib/fonteAmi";
import { familiaPoppins } from "@/lib/devocionalAmi";

const Aninhado = createContext(false);

/**
 * Texto das telas do Devocional AMI: o mesmo `Text` do app, na fonte Poppins.
 * O peso do estilo (`fontWeight`) escolhe o arquivo da fonte. Estilo que já
 * traz `fontFamily` (o texto bíblico, em serifa) fica como está.
 */
export const Text = forwardRef<NativeText, TextProps>(function TextoAmi({ style, children, ...props }, ref) {
  const pronta = useSyncExternalStore(assinarFonteAmi, fonteAmiPronta, fonteAmiPronta);
  const aninhado = useContext(Aninhado);
  const plano = StyleSheet.flatten(style) ?? {};
  // Texto dentro de texto sem peso próprio herda a fonte de fora.
  const herda = aninhado && !plano.fontWeight && !plano.fontFamily;
  const final = !pronta || plano.fontFamily || herda ? style : [plano, { fontFamily: familiaPoppins(plano.fontWeight), fontWeight: "normal" as const }];
  return <TextoDoApp {...props} ref={ref} style={final}><Aninhado.Provider value={true}>{children}</Aninhado.Provider></TextoDoApp>;
});
