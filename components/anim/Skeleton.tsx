import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import { useColors } from "@/contexts/ThemeContext";

/** Skeleton com efeito shimmer (gradiente animado). Substitui ActivityIndicator. */
export function Skeleton({
  width,
  height,
  borderRadius = 8,
  style,
  cor,
}: {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
  /** Cor de fundo do bloco; padrão colors.surface. Use colors.background em peças aninhadas num card surface. */
  cor?: string;
}) {
  const colors = useColors();
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1300,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 400],
  });

  return (
    <View
      style={[
        styles.base,
        { width: width as ViewStyle["width"], height, borderRadius, backgroundColor: cor ?? colors.surface },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.shimmer,
          {
            transform: [{ translateX }],
            backgroundColor: colors.glass,
          },
        ]}
      />
    </View>
  );
}

/** Linha de texto placeholder (títulos, parágrafos). */
export function SkeletonText({
  width = "60%",
  height = 14,
  style,
  cor,
}: {
  width?: number | `${number}%`;
  height?: number;
  style?: ViewStyle;
  cor?: string;
}) {
  return <Skeleton width={width} height={height} borderRadius={6} style={style} cor={cor} />;
}

/** Cartão placeholder (padrão dos cards do app). */
export function SkeletonCard({ height = 90, borderRadius = 16, style }: { height?: number; borderRadius?: number; style?: ViewStyle }) {
  return <Skeleton width="100%" height={height} borderRadius={borderRadius} style={style} />;
}

/** Pilha de cartões placeholder para listas cujo item tem altura conhecida. */
export function SkeletonLista({
  itens = 3,
  alturaItem = 90,
  gap = 12,
  style,
}: {
  itens?: number;
  alturaItem?: number;
  gap?: number;
  style?: ViewStyle;
}) {
  return (
    <View style={[{ gap }, style]}>
      {Array.from({ length: itens }).map((_, i) => (
        <SkeletonCard key={i} height={alturaItem} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: "hidden" },
  shimmer: { position: "absolute", top: 0, bottom: 0, width: 180, opacity: 0.6 },
});
