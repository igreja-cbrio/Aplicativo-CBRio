import ExpoModulesCore
import ActivityKit
import UIKit

// Mesmo contrato de ActivityKit de targets/widget/NextLiveActivity.swift.
@available(iOS 17.0, *)
struct NextActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var confirmado: Bool
    }
    var encontroId: String
    var horarioTexto: String
    var inicioTs: Double
    var fimTs: Double
}

public class NextLiveActivityModule: Module {
    public func definition() -> ModuleDefinition {
        Name("NextLiveActivity")
        Constants(["available": Self.disponivel])
        AsyncFunction("sincronizar") { (payload: [String: Any]?, promise: Promise) in
            guard #available(iOS 17.0, *) else { promise.resolve(); return }
            Task { @MainActor in
                await self.sincronizar(payload)
                promise.resolve()
            }
        }
        AsyncFunction("confirmarPresenca") { (encontroId: String, promise: Promise) in
            guard #available(iOS 17.0, *) else { promise.resolve(); return }
            Task { @MainActor in
                await self.confirmar(encontroId)
                promise.resolve()
            }
        }
    }

    private static var disponivel: Bool {
        if #available(iOS 17.0, *) { return true }
        return false
    }

    @available(iOS 17.0, *) @MainActor
    private func sincronizar(_ payload: [String: Any]?) async {
        let existentes = Activity<NextActivityAttributes>.activities
        guard let payload,
              let id = payload["encontroId"] as? String, !id.isEmpty,
              let horario = payload["horarioTexto"] as? String,
              let inicio = payload["inicioTs"] as? Double,
              let fim = payload["fimTs"] as? Double,
              inicio.isFinite, fim.isFinite,
              inicio <= Date.now.timeIntervalSince1970, fim > Date.now.timeIntervalSince1970 else {
            for atividade in existentes { await atividade.end(nil, dismissalPolicy: .immediate) }
            return
        }

        var jaAberta = false
        for atividade in existentes {
            let atributos = atividade.attributes
            if !jaAberta && atributos.encontroId == id && atributos.inicioTs == inicio && atributos.fimTs == fim {
                jaAberta = true // Nunca volta de confirmado para pendente por causa de um refetch antigo.
            } else {
                await atividade.end(nil, dismissalPolicy: .immediate)
            }
        }
        guard !jaAberta, UIApplication.shared.applicationState == .active,
              ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let atributos = NextActivityAttributes(encontroId: id, horarioTexto: horario, inicioTs: inicio, fimTs: fim)
        let vencimento = Date(timeIntervalSince1970: fim)
        let conteudo = ActivityContent(state: NextActivityAttributes.ContentState(confirmado: false), staleDate: vencimento)
        do {
            let atividade = try Activity.request(attributes: atributos, content: conteudo, pushType: nil)
            Self.agendarFim(atividade, depois: max(0, vencimento.timeIntervalSinceNow), apenasPendente: true)
        } catch {
            // Não afeta a tela NEXT, inclusive quando o iOS limita novas atividades.
        }
    }

    @available(iOS 17.0, *) @MainActor
    private func confirmar(_ encontroId: String) async {
        guard let atividade = Activity<NextActivityAttributes>.activities.first(where: {
            $0.attributes.encontroId == encontroId && !$0.content.state.confirmado
        }) else { return }
        let conteudo = ActivityContent(
            state: NextActivityAttributes.ContentState(confirmado: true),
            staleDate: Date.now.addingTimeInterval(10)
        )
        await atividade.update(conteudo)
        Self.agendarFim(atividade, depois: 10, apenasPendente: false)
    }

    @available(iOS 17.0, *) @MainActor
    private static func agendarFim(_ atividade: Activity<NextActivityAttributes>, depois segundos: Double, apenasPendente: Bool) {
        // Se iOS suspender o app, staleDate protege o conteúdo até a próxima abertura.
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(segundos))
            if !apenasPendente || !atividade.content.state.confirmado {
                await atividade.end(nil, dismissalPolicy: .immediate)
            }
        }
    }
}
