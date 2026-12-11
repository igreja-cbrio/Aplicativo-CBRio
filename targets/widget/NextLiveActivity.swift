import ActivityKit
import WidgetKit
import SwiftUI

// Mesmo contrato de ActivityKit de modules/next-live-activity/ios/NextLiveActivityModule.swift.
struct NextActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var confirmado: Bool
    }
    var encontroId: String
    var horarioTexto: String
    var inicioTs: Double
    var fimTs: Double
}

struct NextLiveActivity: Widget {
    private let destino = URL(string: "cbrio://next?origem=ilha-next")!
    private let teal = Color(red: 0.251, green: 0.502, blue: 0.592)
    private let vermelho = Color(red: 0.937, green: 0.325, blue: 0.314)

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NextActivityAttributes.self) { context in
            HStack(spacing: 12) {
                coracao(32)
                titulos(context)
                Spacer(minLength: 8)
                indicador(context, tamanho: .callout)
            }
            .padding(16)
            .foregroundStyle(.white)
            .activityBackgroundTint(.black)
            .activitySystemActionForegroundColor(.white)
            .widgetURL(destino)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { coracao(24) }
                DynamicIslandExpandedRegion(.trailing) { indicador(context, tamanho: .caption) }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 8) {
                        titulos(context)
                        if !context.state.confirmado && !context.isStale {
                            Link(destination: destino) {
                                Text("Abrir check-in")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 7)
                                    .background(teal, in: Capsule())
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            } compactLeading: {
                coracao(17)
            } compactTrailing: {
                indicador(context, tamanho: .caption2)
            } minimal: {
                coracao(15)
            }
            .widgetURL(destino)
            .keylineTint(teal)
        }
    }

    private func coracao(_ lado: CGFloat) -> some View {
        Image("CBRioHeart").resizable().scaledToFit()
            .frame(width: lado, height: lado)
            .accessibilityHidden(true)
    }

    private func titulos(_ context: ActivityViewContext<NextActivityAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            if context.isStale {
                Text(context.state.confirmado ? "NEXT" : "NEXT · encontro encerrado").font(.headline)
            } else {
                Text(context.state.confirmado ? "Presença confirmada" : "NEXT · acontecendo agora").font(.headline)
            }
            Text("Encontro de hoje · \(context.attributes.horarioTexto)")
                .font(.caption).foregroundStyle(.secondary)
        }
        .lineLimit(1)
    }

    @ViewBuilder
    private func indicador(_ context: ActivityViewContext<NextActivityAttributes>, tamanho: Font.TextStyle) -> some View {
        if context.isStale {
            Text("NEXT").font(.system(tamanho, weight: .semibold))
        } else if context.state.confirmado {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
                .accessibilityLabel(Text("Presença confirmada"))
        } else {
            HStack(spacing: 3) {
                Circle().fill(vermelho).frame(width: 4, height: 4).accessibilityHidden(true)
                Text(timerInterval: Date(timeIntervalSince1970: context.attributes.inicioTs)...Date(timeIntervalSince1970: context.attributes.fimTs), countsDown: true, showsHours: false)
                    .font(.system(tamanho, design: .monospaced))
                    .lineLimit(1)
                    .multilineTextAlignment(.trailing)
                    .frame(width: tamanho == .caption2 ? 38 : 52)
                    .accessibilityLabel(Text("Tempo restante do NEXT"))
            }
        }
    }
}
