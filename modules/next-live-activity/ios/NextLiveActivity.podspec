Pod::Spec.new do |s|
  s.name = 'NextLiveActivity'
  s.version = '1.0.0'
  s.summary = 'Live Activity do NEXT na Dynamic Island.'
  s.description = 'Cria, atualiza e encerra a Live Activity do encontro do NEXT via ActivityKit.'
  s.author = 'CBRio'
  s.homepage = 'https://cbrio.org'
  s.platforms = { :ios => '15.1' }
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # Fraco de propósito: ActivityKit só existe do iOS 16.1 em diante e todo o
  # uso é gateado por #available. Link forte quebraria o app em iPhones velhos.
  s.weak_frameworks = 'ActivityKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
