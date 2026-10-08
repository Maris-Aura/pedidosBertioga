-- Configurações de impressão térmica / aceite automático.
-- Neste projeto as lojas ficam em `app_store_state.data` (JSON).
-- Campos esperados em `data.stores[]` (store_settings lógicos):

-- auto_accept_orders   boolean  default false
-- auto_print_orders    boolean  default false
-- printer_paper_width  text     '80mm' | '58mm'  default '80mm'
-- printer_copies       int      default 1

-- Aliases legados ainda sincronizados pelo app:
-- auto_print_on_accept, print_width, print_copies

comment on table public.app_store_state is
  'Snapshot da loja (cardápio + settings). Inclui auto_accept_orders, auto_print_orders, printer_paper_width, printer_copies.';
