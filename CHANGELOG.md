# Notas de Atualização — MinhaFatura

## 09/12/2026

### Novidades
- **Central de Notificações no sininho:**
  - Alerta **1 dia antes do vencimento**, no **dia do vencimento** (caso ainda não marcada como paga) e **após o vencimento** (*"venceu há 1 dia"* / *"há X dias"*).
  - Alerta de **devedores pendentes** no vencimento (ou após) da fatura, agrupando os valores não recebidos por pessoa e cartão.
  - Alertas de **fechamento de fatura hoje** e de **limite utilizado ultrapassado**.
  - Popover com contador de não lidas, *"Marcar todas como lidas"*, links diretos para Faturas/Devedores/Resumo e switches individuais em *Perfil → Parâmetros → Notificações*.
- **Personalização da tela de Resumo (Dashboard):**
  - Blocos reorganizáveis por **arrastar e soltar** (com expansão automática quando um bloco par é ocultado).
  - Controle para **ativar/desativar blocos** e botão **"Restaurar ordem"** em *Perfil → Parâmetros → Preferências Gerais*.
  - Removido o bloco *"Atenção aos Vencimentos"* (redundante) e ajustado **"Próximas Faturas"** para exibir somente a fatura do mês seguinte à atual.
- **Aviso de Limite Utilizado:**
  - Nova régua de configuração em *Parâmetros → Preferências Gerais* (`1%` a `100%`, padrão `100%` desativado) exibindo a porcentagem acima e o valor em R$ abaixo.
  - Quando o comprometimento ultrapassa o limite definido, o valor em **"Total Utilizado"** fica em vermelho e o ícone superior direito muda para o ícone de atenção (`warning`).
- **Menu de Cartões Arquivados:**
  - Novo submenu **Ativos / Arquivados** dentro da aba *Cartões* com ação para **Desarquivar** cartões diretamente na interface (`PATCH /api/cards/[id]`).
- **Menu lateral recolhível:**
  - Botão na borda do menu lateral para alternar entre modo completo e modo somente ícones, com estado persistido.
- **Aviso "Vence hoje" em faturas:**
  - Faturas não pagas no próprio dia do vencimento agora exibem o badge âmbar **"Vence hoje"** em Faturas e no Resumo.

### Melhorias e Correções
- **Edição de transações sem duplicar/dividir:**
  - Editar com *"Apenas esta parcela"* ou *"Daqui em diante"* agora mantém sempre o **mesmo ID da transação** e preserva a numeração original das parcelas (ex.: `6/10` permanece `6/10`), identificando a parcela exata pelo `installmentId`.
  - Bloqueada a alteração de **Cartão** ao editar transações **parceladas** (na tela e na API), mantendo a troca liberada para transações **à vista** e **fixas mensais**.
- **Parâmetro "Mostrar transações conforme fatura" em todas as telas:**
  - Agora sincronizado via cookie + `localStorage` e aplicado de forma unificada no **Resumo**, **Transações** e **Gastos Compartilhados (Devedores)**, incluindo correção do overflow de datas no dia 31 em fevereiro.
- **Data original em transações parceladas:**
  - Na tela de *Transações* (e exportação CSV), compras parceladas agora exibem sempre a **data original da compra**, igual à fatura física do cartão.
