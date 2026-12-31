
    // ----------------------------------------------------------------------------
    // 1. CRIPTOGRAFIA SHA-256 PURA EM JAVASCRIPT (FIPS 180-4 — COMPATÍVEL EDGE/FILE://)
    // ----------------------------------------------------------------------------
    const memoryFallbackStore = {};
    const safeStorage = {
      getItem(key) {
        try {
          return window.localStorage.getItem(key);
        } catch (e) {
          return Object.prototype.hasOwnProperty.call(memoryFallbackStore, key) ? memoryFallbackStore[key] : null;
        }
      },
      setItem(key, val) {
        try {
          window.localStorage.setItem(key, val);
        } catch (e) {
          memoryFallbackStore[key] = String(val);
        }
      },
      removeItem(key) {
        try {
          window.localStorage.removeItem(key);
        } catch (e) {
          delete memoryFallbackStore[key];
        }
      }
    };

    // ----------------------------------------------------------------------------
    // APARÊNCIA PERSONALIZÁVEL (preferências locais, independentes dos CSV)
    // ----------------------------------------------------------------------------
    const PG_THEME_PRESETS = [
      { name: 'Original • Petróleo', primary: '#0F4C5C', accent: '#2A9D8F', canvas: '#F8FAFC' },
      { name: 'Oceano', primary: '#174A86', accent: '#087A9A', canvas: '#F0F7FF' },
      { name: 'Lavanda', primary: '#51378C', accent: '#8050A5', canvas: '#F5F1FC' },
      { name: 'Esmeralda', primary: '#145949', accent: '#24835E', canvas: '#EFF8F2' },
      { name: 'Rosé', primary: '#833C55', accent: '#A34B6F', canvas: '#FFF3F6' },
      { name: 'Grafite', primary: '#253344', accent: '#9A6930', canvas: '#F5F5F4' }
    ];
    const PG_THEME_FIELDS = ['primary', 'accent', 'canvas'];
    let pgThemeCurrent = { ...PG_THEME_PRESETS[0] };
    let pgThemeDraft = null;
    let pgThemeOriginal = null;
    let pgThemeOwner = null;
    let pgThemeReturnFocus = null;

    function pgThemeScope() {
      return AppState.currentUser ? 'user:' + encodeURIComponent(String(AppState.currentUser.id || AppState.currentUser.email)) : 'guest';
    }
    function pgThemeKey(scope) { return 'podogestor_appearance_v1_' + scope; }
    function pgThemeNormalize(input) {
      const result = {};
      for (const field of PG_THEME_FIELDS) {
        const raw = input && input[field];
        result[field] = typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw)
          ? raw.toUpperCase() : PG_THEME_PRESETS[0][field];
      }
      return result;
    }
    function pgThemeRead(scope) {
      try {
        const stored = safeStorage.getItem(pgThemeKey(scope));
        return stored ? pgThemeNormalize(JSON.parse(stored)) : null;
      } catch (error) { return null; }
    }
    function pgRgb(hex) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function pgMix(a, b, weight) {
      return a.map((v, i) => Math.round(v * (1 - weight) + b[i] * weight));
    }
    function pgLuminance(rgb) {
      const c = rgb.map(v => {
        const s = v / 255;
        return s <= .04045 ? s / 12.92 : Math.pow((s + .055) / 1.055, 2.4);
      });
      return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    }
    function pgWhiteContrast(rgb) { return 1.05 / (pgLuminance(rgb) + .05); }
    function pgDarkenForWhite(rgb, ratio) {
      let result = rgb;
      for (let i = 0; i <= 100 && pgWhiteContrast(result) < ratio; i++) {
        result = pgMix(rgb, [0, 0, 0], (i + 1) / 100);
      }
      return result;
    }
    function pgLightCanvas(rgb) {
      let result = rgb;
      for (let i = 0; i < 100 && pgLuminance(result) < .82; i++) {
        result = pgMix(rgb, [255, 255, 255], (i + 1) / 100);
      }
      return result;
    }
    function pgThemeApply(input) {
      const colors = pgThemeNormalize(input);
      const p = pgDarkenForWhite(pgRgb(colors.primary), 5.5);
      const a = pgDarkenForWhite(pgRgb(colors.accent), 4.5);
      const white = [255,255,255], black = [0,0,0];
      const vars = {
        'primary': p,
        'primary-dark': pgMix(p, black, .28),
        'primary-light': pgDarkenForWhite(pgMix(p, white, .12), 4.5),
        'accent': a,
        'accent-dark': pgMix(a, black, .25),
        'accent-soft': pgMix(pgRgb(colors.accent), white, .90),
        'accent-hover': pgMix(a, black, .12),
        'on-primary-soft': pgMix(a, white, .97),
        'on-primary-muted': pgMix(a, white, .94),
        'on-primary-accent': pgMix(a, white, .92),
        'canvas': pgLightCanvas(pgRgb(colors.canvas))
      };
      for (const [name, rgb] of Object.entries(vars)) {
        document.documentElement.style.setProperty('--pg-' + name, rgb.join(' '));
      }
      document.documentElement.style.colorScheme = 'light';
      pgThemeCurrent = colors;
    }
    function pgThemeLoadForUser() {
      const scope = pgThemeScope();
      const fallback = scope === 'guest' ? null : pgThemeRead('guest');
      pgThemeApply(pgThemeRead(scope) || fallback || PG_THEME_PRESETS[0]);
    }
    function pgThemeEqual(a, b) {
      return PG_THEME_FIELDS.every(field => a[field] === b[field]);
    }
    function pgThemeTrigger() {
      return '<button type="button" class="pg-theme-trigger no-print" data-pg-click="a1" aria-haspopup="dialog" title="Personalizar cores e aparência"><span class="pg-theme-dots" aria-hidden="true"><i></i><i></i></span><span>Aparência</span></button>';
    }
    function pgThemeOpen() {
      const dialog = document.getElementById('pg-theme-dialog');
      if (!dialog || dialog.open) return;
      pgThemeReturnFocus = document.activeElement;
      pgThemeOwner = pgThemeScope();
      pgThemeOriginal = { ...pgThemeCurrent };
      pgThemeDraft = { ...pgThemeCurrent };
      const fieldLabels = { primary: 'Cor principal', accent: 'Cor de destaque', canvas: 'Fundo da área de trabalho' };
      dialog.innerHTML = `
        <div class="pg-theme-head">
          <div><h2 id="pg-theme-title">Personalizar aparência</h2><p>Escolha um tema pronto ou componha sua própria paleta.</p></div>
          <button type="button" class="pg-theme-close" data-pg-click="a2" aria-label="Fechar sem salvar">×</button>
        </div>
        <div class="pg-theme-content">
          <div class="pg-theme-section">
            <h3>Paletas de cores</h3>
            <div class="pg-presets">
              ${PG_THEME_PRESETS.map((preset, i) => `
                <button type="button" class="pg-preset" data-theme-preset="${i}" data-pg-click="a3" data-pg-click-args="${esc(JSON.stringify([i]))}" aria-pressed="false">
                  <span class="pg-preset-colors" aria-hidden="true">${PG_THEME_FIELDS.map(f => `<span style="background:${preset[f]}"></span>`).join('')}</span>
                  <span class="pg-preset-name">${esc(preset.name)}</span>
                </button>`).join('')}
            </div>
            <div class="pg-color-list">
              <h3 style="margin:0 0 2px">Personalizar cores</h3>
              ${PG_THEME_FIELDS.map(field => `
                <div class="pg-color-row">
                  <input id="pg-color-${field}" type="color" value="${esc(pgThemeDraft[field])}" data-pg-input="a4" data-pg-input-args="${esc(JSON.stringify([String(field)]))}" aria-label="${fieldLabels[field]}">
                  <div><label for="pg-color-${field}">${fieldLabels[field]}</label><small id="pg-hex-${field}">${pgThemeDraft[field]}</small></div>
                </div>`).join('')}
            </div>
          </div>
          <div class="pg-theme-section">
            <h3>Pré-visualização</h3>
            <div class="pg-preview" aria-hidden="true">
              <div class="pg-preview-side"><div class="pg-preview-brand">PodoGestor Pro</div><div class="pg-preview-nav active">Agenda</div><div class="pg-preview-nav">Pacientes</div><div class="pg-preview-nav">Financeiro</div></div>
              <div class="pg-preview-main"><div class="pg-preview-top">Agenda Clínica</div><div class="pg-preview-card"><span>Visual de exemplo</span><strong>12</strong><span>Atendimentos</span></div><div class="pg-preview-button">+ Novo agendamento</div></div>
            </div>
            <p class="pg-preview-caption">As alterações aparecem imediatamente na aplicação. Salve para manter sua escolha.</p>
            <div class="pg-theme-tip">As cores podem ser ajustadas automaticamente para manter o contraste. O fundo permanece claro para preservar a leitura dos dados clínicos. A preferência é salva neste navegador${AppState.currentUser ? ', para o seu usuário' : ''}.</div>
          </div>
        </div>
        <div class="pg-theme-footer">
          <button type="button" class="pg-theme-reset" data-pg-click="a5">Restaurar padrão</button>
          <div class="pg-theme-actions">
            <button type="button" class="pg-theme-cancel" data-pg-click="a2">Cancelar</button>
            <button type="button" class="pg-theme-save" data-pg-click="a6">Salvar tema</button>
          </div>
        </div>`;
      pgThemeSyncControls();
      dialog.showModal();
    }
    function pgThemeSyncControls() {
      if (!pgThemeDraft) return;
      for (const field of PG_THEME_FIELDS) {
        const input = document.getElementById('pg-color-' + field);
        const value = document.getElementById('pg-hex-' + field);
        if (input && input.value.toUpperCase() !== pgThemeDraft[field]) input.value = pgThemeDraft[field];
        if (value) value.textContent = pgThemeDraft[field];
      }
      document.querySelectorAll('#pg-theme-dialog [data-theme-preset]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(pgThemeEqual(pgThemeDraft, PG_THEME_PRESETS[Number(btn.dataset.themePreset)])));
      });
    }
    function pgThemeSelect(index) {
      if (!pgThemeDraft || !PG_THEME_PRESETS[index]) return;
      pgThemeDraft = pgThemeNormalize(PG_THEME_PRESETS[index]);
      pgThemeApply(pgThemeDraft);
      pgThemeSyncControls();
    }
    function pgThemeChange(field, value) {
      if (!pgThemeDraft || !PG_THEME_FIELDS.includes(field)) return;
      pgThemeDraft = pgThemeNormalize({ ...pgThemeDraft, [field]: value });
      pgThemeApply(pgThemeDraft);
      pgThemeSyncControls();
    }
    function pgThemeFinish() {
      const dialog = document.getElementById('pg-theme-dialog');
      if (dialog && dialog.open) dialog.close();
      pgThemeDraft = pgThemeOriginal = pgThemeOwner = null;
      if (pgThemeReturnFocus && pgThemeReturnFocus.isConnected) pgThemeReturnFocus.focus();
      pgThemeReturnFocus = null;
    }
    function pgThemeCancel() {
      if (pgThemeOriginal) pgThemeApply(pgThemeOriginal);
      pgThemeFinish();
    }
    function pgThemeSave() {
      if (!pgThemeDraft || pgThemeOwner !== pgThemeScope()) { pgThemeCancel(); return; }
      const theme = pgThemeNormalize(pgThemeDraft);
      safeStorage.setItem(pgThemeKey(pgThemeOwner), JSON.stringify(theme));
      pgThemeApply(theme);
      let persisted = false;
      try {
        const raw = window.localStorage.getItem(pgThemeKey(pgThemeOwner));
        persisted = !!raw && pgThemeEqual(pgThemeNormalize(JSON.parse(raw)), theme);
      } catch (error) {}
      pgThemeFinish();
      showToast(persisted ? 'Tema personalizado salvo!' : 'Tema aplicado nesta sessão.', persisted ? 'success' : 'info');
    }

    // ----------------------------------------------------------------------------
    // 3. UTILITÁRIOS DE DATA, MOEDA E SANITIZAÇÃO
    // ----------------------------------------------------------------------------
    function getTodayISO() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function addDaysISO(isoDate, days) {
      const [y, m, d] = isoDate.split('-').map(Number);
      const dt = new Date(y, m - 1, d + days);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }

    function formatDateBR(iso) {
      if (!iso) return '—';
      const clean = String(iso).split('T')[0];
      const parts = clean.split('-');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '—';
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function formatCurrencyBRL(val) {
      const num = Number(val) || 0;
      return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function timeToMinutes(hhmm) {
      if (!hhmm || !hhmm.includes(':')) return 0;
      const [h, m] = hhmm.split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    }

    function minutesToTime(totalMins) {
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    function esc(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function uid(prefix = 'ID') {
      return `${prefix}_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    }

    function showToast(message, type = 'success') {
      const container = document.getElementById('toast-container');
      if (!container) return;
      const colors = {
        success: 'bg-emerald-700 text-white border-emerald-500',
        error: 'bg-rose-700 text-white border-rose-500',
        warning: 'bg-amber-600 text-white border-amber-400',
        info: 'bg-petrol text-white border-mint'
      };
      const el = document.createElement('div');
      el.className = `pointer-events-auto border-l-4 rounded-xl px-4 py-3 shadow-lg text-xs sm:text-sm font-medium flex items-center justify-between gap-3 transition-all ${colors[type] || colors.info}`;
      el.innerHTML = `<span>${esc(message)}</span><button data-pg-click="a7" class="opacity-80 hover:opacity-100 font-bold">✕</button>`;
      container.appendChild(el);
      setTimeout(() => el.remove(), 4500);
    }

    // ----------------------------------------------------------------------------
    // 4. ESQUEMA DAS 8 TABELAS EM MySQL & PARSER / SERIALIZER RFC-4180
    // ----------------------------------------------------------------------------
    const CSV_SCHEMAS = {
      usuarios: {
        fileName: 'usuarios.csv',
        path: 'usuarios',
        label: 'Usuários & Perfis RBAC',
        columns: ['id', 'nome', 'email', 'senha_hash', 'perfil', 'registro_profissional', 'especialidade', 'sala_padrao', 'cor_agenda', 'ativo', 'criado_em']
      },
      servicos: {
        fileName: 'servicos.csv',
        path: 'servicos',
        label: 'Catálogo de Serviços Podológicos',
        columns: ['id', 'nome', 'categoria', 'duracao_min', 'intervalo_min', 'valor', 'ativo']
      },
      pacientes: {
        fileName: 'pacientes.csv',
        path: 'pacientes',
        label: 'Cadastro de Pacientes',
        columns: ['id', 'nome', 'cpf', 'data_nascimento', 'sexo', 'telefone', 'email', 'endereco', 'diabetico', 'hipertenso', 'anticoagulante', 'alergias', 'medicamentos', 'observacoes_clinicas', 'consentimento_lgpd', 'status', 'criado_em']
      },
      agendamentos: {
        fileName: 'agendamentos.csv',
        path: 'agendamentos',
        label: 'Agenda de Consultas e Bloqueios',
        columns: ['id', 'tipo', 'paciente_id', 'profissional_id', 'servico_id', 'unidade', 'sala', 'data', 'hora_inicio', 'hora_fim', 'status', 'valor', 'motivo_cancelamento', 'observacoes', 'criado_em']
      },
      prontuarios: {
        fileName: 'prontuarios.csv',
        path: 'prontuarios',
        label: 'Prontuário Eletrônico Podológico (PEP)',
        columns: ['id', 'agendamento_id', 'paciente_id', 'profissional_id', 'data', 'queixa_principal', 'avaliacao_pe_direito', 'avaliacao_pe_esquerdo', 'procedimentos_realizados', 'insumos_utilizados', 'orientacoes_paciente', 'evolucao_clinica', 'criado_em']
      },
      financeiro: {
        fileName: 'financeiro.csv',
        path: 'financeiro',
        label: 'Fluxo de Caixa & Contas',
        columns: ['id', 'tipo', 'categoria', 'descricao', 'paciente_id', 'agendamento_id', 'data_vencimento', 'data_pagamento', 'forma_pagamento', 'valor', 'status', 'criado_em']
      },
      estoque: {
        fileName: 'estoque.csv',
        path: 'estoque',
        label: 'Controle de Estoque e Insumos',
        columns: ['id', 'codigo', 'nome', 'categoria', 'unidade_medida', 'quantidade_atual', 'estoque_minimo', 'custo_unitario', 'lote', 'validade', 'fornecedor', 'atualizado_em', 'fornecedor_endereco', 'fornecedor_telefone_fixo', 'fornecedor_celular', 'fornecedor_representante']
      },
      auditoria_lgpd: {
        fileName: 'auditoria_lgpd.csv',
        path: 'auditoria_lgpd',
        label: 'Trilha de Auditoria LGPD',
        columns: ['id', 'data_hora', 'usuario_email', 'usuario_nome', 'acao', 'tabela', 'registro_id', 'detalhes']
      }
    };

    function parseCSVText(rawText, columns) {
      if (!rawText || !rawText.trim()) return [];
      const text = rawText.replace(/^\uFEFF/, '');
      const rows = [];
      let curField = '';
      let curRow = [];
      let inQuotes = false;

      const firstLine = text.split(/\r?\n/)[0] || '';
      const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
          if (ch === '"' && next === '"') {
            curField += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            curField += ch;
          }
        } else {
          if (ch === '"') {
            inQuotes = true;
          } else if (ch === delimiter) {
            curRow.push(curField);
            curField = '';
          } else if (ch === '\r' && next === '\n') {
            curRow.push(curField);
            rows.push(curRow);
            curRow = [];
            curField = '';
            i++;
          } else if (ch === '\n' || ch === '\r') {
            curRow.push(curField);
            rows.push(curRow);
            curRow = [];
            curField = '';
          } else {
            curField += ch;
          }
        }
      }
      if (curField.length > 0 || curRow.length > 0) {
        curRow.push(curField);
        rows.push(curRow);
      }

      if (rows.length <= 1) return [];
      const header = rows[0].map((h) => h.trim());
      const records = [];

      for (let r = 1; r < rows.length; r++) {
        const line = rows[r];
        if (line.length === 1 && line[0].trim() === '') continue;
        const obj = {};
        columns.forEach((col, idx) => {
          const headerIdx = header.indexOf(col);
          const val = headerIdx >= 0 ? line[headerIdx] : line[idx];
          obj[col] = val !== undefined ? val : '';
        });
        records.push(obj);
      }
      return records;
    }

    function serializeToCSV(records, columns) {
      const escapeField = (val) => {
        const s = val === null || val === undefined ? '' : String(val);
        if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };
      const lines = [columns.join(';')];
      for (const rec of records) {
        lines.push(columns.map((col) => escapeField(rec[col])).join(';'));
      }
      return '\uFEFF' + lines.join('\r\n');
    }

    // ----------------------------------------------------------------------------
    // 5. DADOS INICIAIS DE FALLBACK (CASO MySQL AINDA NÃO EXISTA)
    // ----------------------------------------------------------------------------
    async function api(url, method='GET', body) {
      if(location.protocol==='file:') throw new Error('Abra a URL HTTPS publicada no Render ou execute o servidor local. Não abra o HTML diretamente.');
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),65000);
      try{
        let r;
        try{r=await fetch(url,{method,credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:body===undefined?{}:{'Content-Type':'application/json','X-PodoGestor-Request':'1'},body:body===undefined?undefined:JSON.stringify(body)});}
        catch(e){throw new Error(e.name==='AbortError'?'O servidor excedeu o tempo de resposta. Confira o terminal e a conexão MySQL.':'API inacessível. Aguarde a inicialização do Render e tente novamente.');}
        let msg;
        try{msg=await r.json();}
        catch(e){throw new Error('API V4 indisponível. Abra o endereço HTTPS do Render ou o servidor Node.js local, não o GitHub Pages.');}
        if(!r.ok){if(r.status===401&&url!=='/api/login'&&url!=='/api/me')clearLocalSession();const error=new Error(msg.error||('Erro HTTP '+r.status));error.status=r.status;throw error;}
        return msg;
      } finally{clearTimeout(timer);}
    }
    const CsvFileEngine = {
      cache:{}, baseline:{}, dirtyTables:{}, writeQueue:Promise.resolve(), connected:false, needsPermissionActivation:false, folderName:'MySQL', sourceMode:'MySQL / TiDB', lastSyncAt:null,lastOperation:'Aguardando conexão',
      connectionMessage:'Aguardando teste de conexão...', hasActiveUser:null, checking:false,
      isSupported(){return false;}, isConnected(){return this.connected;},
      async tryAutoRestoreConnection(){
        if(this.checking)return this.connected;
        this.checking=true;this.connectionMessage='Verificando a API e o banco MySQL...'; updateConnectionPanel();
        try{const result=await api('/api/health');if(result.ok!==true||result.version!=='4.0.0'||result.tables!==8||!result.sessions)throw new Error('API incompatível. Verifique se o Render está executando a V4.');
          this.connected=true;this.folderName=result.database;this.hasActiveUser=result.hasActiveUser;
          this.connectionMessage='MySQL conectado • '+result.tables+' tabelas verificadas.'+(result.hasActiveUser===false?' Nenhum usuário ativo. Configure o administrador inicial.':'');}
        catch(e){this.connected=false;this.hasActiveUser=null;this.connectionMessage=e.message;}
        finally{this.checking=false;updateConnectionPanel();}
        return this.connected;
      },
      async connectFolder(){return this.tryAutoRestoreConnection();}, async disconnectFolder(){}, async activateSavedHandleOnGesture(){return false;},
      async readTable(k){
        if(!canRead(k)){this.cache[k]=[];this.baseline[k]=[];return [];}
        const rows=await api('/api/tables/'+k);this.cache[k]=rows;this.baseline[k]=JSON.parse(JSON.stringify(rows));return rows;
      },
      async readTables(keys){await Promise.all(keys.map(k=>this.readTable(k)));},
      async readAllTables(){await this.readTables(Object.keys(CSV_SCHEMAS).filter(canRead));},
      writeTable(k,rows,skip=false){const task=this.writeQueue.catch(()=>{}).then(()=>this._performWriteTable(k,rows,skip));this.writeQueue=task;return task;},
      async _performWriteTable(k,rows){
        const old=this.baseline[k]||[], map=new Map(old.map(r=>[r.id,JSON.stringify(r)])), ids=new Set(rows.map(r=>r.id));
        const upserts=rows.filter(r=>map.get(r.id)!==JSON.stringify(r)),deletes=old.filter(r=>!ids.has(r.id)).map(r=>r.id);
        const touched=new Set([...upserts.map(r=>r.id),...deletes]);
        try{
          await api('/api/tables/'+k,'PATCH',{upserts,deletes,expected:old.filter(r=>touched.has(r.id))});
          this.lastSyncAt=new Date();this.lastOperation='Gravado no MySQL';
        }finally{
          // Senhas dos formulários nunca entram no cache pós-requisição.
          for(const row of rows)delete row.newPassword;
          await this.readTable(k).catch(()=>{this.cache[k]=[];this.baseline[k]=[];});
        }
        return true;
      },
      async downloadSingleCSV(tableKey) {
        if(!canRead(tableKey))return showToast('Acesso não permitido.','error');
        await this.readTable(tableKey);
        const schema = CSV_SCHEMAS[tableKey];
        const records = this.cache[tableKey] || [];
        const csvContent = serializeToCSV(records, schema.columns);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = schema.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      },

      async downloadAllCSVs() {
        await this.readAllTables(false);
        const keys = Object.keys(CSV_SCHEMAS).filter(canRead);
        for (let i = 0; i < keys.length; i++) {
          await this.downloadSingleCSV(keys[i]);
        }
        showToast('Exportação das tabelas permitidas concluída.', 'success');
      },

      async importCSVFiles(fileList) {
        if (!fileList || fileList.length === 0) return;
        if(!isAdmin())return showToast('Importação exclusiva do administrador.','error');
        if(!window.confirm('Importar CSV atualiza registros de mesmo ID. Confirme que fez backup antes de continuar.'))return;
        let importedCount = 0;
        for (const file of Array.from(fileList)) {
          const cleanName = file.name.toLowerCase().trim();
          const matchedKey = Object.keys(CSV_SCHEMAS).find((k) => CSV_SCHEMAS[k].fileName === cleanName);
          if (!matchedKey || matchedKey==='auditoria_lgpd') {
            showToast(`Arquivo ignorado (${file.name}): nome não corresponde a uma tabela do sistema.`, 'warning');
            continue;
          }
          const text = await file.text();
          const columns=CSV_SCHEMAS[matchedKey].columns;
          const header=text.replace(/^\uFEFF/,'').split(/\r?\n/)[0].split(text.split(/\r?\n/)[0].includes(';')?';':',').map(x=>x.trim().replace(/^"|"$/g,''));
          if(!columns.every(c=>header.includes(c)))throw new Error('Cabeçalho CSV incompatível: '+file.name);
          const parsed=parseCSVText(text,columns);
          for(let i=0;i<parsed.length;i+=500)await api('/api/tables/'+matchedKey,'PATCH',{upserts:parsed.slice(i,i+500),deletes:[],importMode:true});
          await this.readTable(matchedKey);
          importedCount++;
        }
        if (importedCount > 0) {
          showToast(`${importedCount} arquivo(s) .csv carregado(s) com sucesso!`, 'success');
          await navigateTo(AppState.activeTab);
        }
      }
    };

    // ----------------------------------------------------------------------------
    // 7. CONTROLE DE PERFIS (RBAC) & ESTADO DA APLICAÇÃO
    // ----------------------------------------------------------------------------
    const ROLES = {
      ADMIN: {
        label: 'Administrador',
        badge: 'bg-petrol text-white',
        tabs: ['dashboard', 'agenda', 'pacientes', 'prontuario', 'financeiro', 'estoque', 'profissionais', 'relatorios', 'configuracoes']
      },
      MANAGER: {
        label: 'Gestor',
        badge: 'bg-indigo-600 text-white',
        tabs: ['dashboard', 'agenda', 'pacientes', 'financeiro', 'estoque', 'profissionais', 'relatorios', 'configuracoes']
      },
      PODOLOGIST: {
        label: 'Podólogo(a)',
        badge: 'bg-mint text-white',
        tabs: ['dashboard', 'agenda', 'pacientes', 'prontuario', 'estoque']
      },
      RECEPTIONIST: {
        label: 'Recepcionista',
        badge: 'bg-sky-600 text-white',
        tabs: ['dashboard', 'agenda', 'pacientes', 'financeiro']
      }
    };

    const READ_ACCESS={
      ADMIN:Object.keys(CSV_SCHEMAS),MANAGER:Object.keys(CSV_SCHEMAS).filter(k=>k!=='prontuarios'),
      PODOLOGIST:['usuarios','servicos','pacientes','agendamentos','prontuarios','estoque'],
      RECEPTIONIST:['usuarios','servicos','pacientes','agendamentos','financeiro']
    };
    function isAdmin(){return AppState.currentUser?.perfil==='ADMIN';}
    function canRead(k){return !!READ_ACCESS[AppState.currentUser?.perfil]?.includes(k);}
    function canClinical(){return ['ADMIN','PODOLOGIST'].includes(AppState.currentUser?.perfil);}
    const NAV_ITEMS = [
      { id: 'dashboard', label: 'Dashboard', icon: '📊', tables: ['agendamentos', 'pacientes', 'financeiro', 'estoque', 'servicos', 'usuarios'] },
      { id: 'agenda', label: 'Agenda Clínica', icon: '📅', tables: ['agendamentos', 'pacientes', 'servicos', 'usuarios'] },
      { id: 'pacientes', label: 'Pacientes', icon: '🦶', tables: ['pacientes', 'agendamentos', 'prontuarios', 'financeiro'] },
      { id: 'prontuario', label: 'Prontuário (PEP)', icon: '📋', tables: ['prontuarios', 'pacientes', 'agendamentos', 'usuarios', 'estoque'] },
      { id: 'financeiro', label: 'Financeiro', icon: '💰', tables: ['financeiro', 'pacientes', 'agendamentos'] },
      { id: 'estoque', label: 'Estoque & Insumos', icon: '📦', tables: ['estoque'] },
      { id: 'profissionais', label: 'Profissionais', icon: '🩺', tables: ['usuarios', 'agendamentos'] },
      { id: 'relatorios', label: 'Relatórios', icon: '📈', tables: ['agendamentos', 'pacientes', 'financeiro', 'servicos', 'usuarios'] },
      { id: 'configuracoes', label: 'MySQL & Configurações', icon: '🗂️', tables: ['usuarios', 'servicos', 'auditoria_lgpd'] }
    ];

    const STATUS_CONFIG = {
      AGENDADA: { label: 'Agendada', badge: 'bg-blue-100 text-blue-800 border-blue-200', card: 'bg-blue-50/90 border-l-4 border-blue-500 text-blue-950' },
      CONFIRMADA: { label: 'Confirmada', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', card: 'bg-emerald-50/90 border-l-4 border-emerald-500 text-emerald-950' },
      EM_ATENDIMENTO: { label: 'Em Atendimento', badge: 'bg-purple-100 text-purple-800 border-purple-200', card: 'bg-purple-50/90 border-l-4 border-purple-500 text-purple-950' },
      CONCLUIDA: { label: 'Concluída', badge: 'bg-slate-200 text-slate-800 border-slate-300', card: 'bg-slate-100 border-l-4 border-slate-500 text-slate-800' },
      CANCELADA: { label: 'Cancelada', badge: 'bg-rose-100 text-rose-800 border-rose-200', card: 'bg-rose-50/90 border-l-4 border-rose-500 text-rose-950 opacity-75' },
      NAO_COMPARECEU: { label: 'Não Compareceu', badge: 'bg-orange-100 text-orange-800 border-orange-200', card: 'bg-orange-50/90 border-l-4 border-orange-500 text-orange-950' },
      BLOQUEIO: { label: 'Horário Bloqueado', badge: 'bg-amber-100 text-amber-800 border-amber-300', card: 'bg-amber-50/90 border-l-4 border-amber-500 text-amber-950' }
    };

    const AppState = {
      currentUser: null,
      activeTab: 'agenda',
      mobileMenuOpen: false,
      isLoadingScreen: false,
      agendaView: 'week', // 'day' | 'week' | 'list'
      agendaDate: getTodayISO(),
      agendaProfFilter: 'ALL',
      agendaStatusFilter: 'ALL',
      agendaSearch: '',
      patientSearch: '',
      selectedPatientId: null,
      patientProfileTab: 'dados',
      pepPatientFilter: 'ALL',
      finTypeFilter: 'ALL',
      finStatusFilter: 'ALL',
      stockSearch: '',
      stockSupplier: '',
      configTab: 'csv_hub'
    };

    // ----------------------------------------------------------------------------
    // 8. NAVEGAÇÃO COM LEITURA DE MySQL ANTES DE RENDERIZAR
    // ----------------------------------------------------------------------------
    async function navigateTo(tabId, forceReloadFromDisk = false) {
      if (!AppState.currentUser) {
        renderApp();
        return;
      }
      const allowedTabs = ROLES[AppState.currentUser.perfil]?.tabs || ['agenda'];
      const targetTab = allowedTabs.includes(tabId) ? tabId : allowedTabs[0];
      AppState.activeTab = targetTab;
      AppState.mobileMenuOpen = false;
      AppState.isLoadingScreen = true;
      renderApp();

      const navSpec = NAV_ITEMS.find((n) => n.id === targetTab);
      const tablesToLoad = navSpec ? navSpec.tables : Object.keys(CSV_SCHEMAS);
      try { await CsvFileEngine.readTables(tablesToLoad, forceReloadFromDisk); } catch(e){showToast(e.message,'error');} finally {AppState.isLoadingScreen=false;renderApp();}
    }

    function openModal(htmlContent) {
      const root = document.getElementById('modal-root');
      root.innerHTML = htmlContent;
      root.classList.remove('hidden');
      root.classList.add('flex');
    }

    function closeModal() {
      const root = document.getElementById('modal-root');
      root.innerHTML = '';
      root.classList.add('hidden');
      root.classList.remove('flex');
    }

    // ----------------------------------------------------------------------------
    // 9. TELA DE AUTENTICAÇÃO (LOGIN)
    // ----------------------------------------------------------------------------
    function renderLoginScreen() {
      const connected = CsvFileEngine.isConnected();
      const rememberedEmail = safeStorage.getItem('podogestor_remember_email') || '';

      return `
        <div class="min-h-screen bg-gradient-to-br from-petrol-dark via-petrol to-mint-dark flex items-center justify-center p-4">
          <div class="max-w-5xl w-full bg-white rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-white/20">
            
            <!-- Coluna Institucional & Status MySQL -->
            <div class="lg:col-span-5 bg-petrol text-white p-7 sm:p-9 flex flex-col justify-between">
              <div>
                <div class="flex items-center gap-3 mb-6">
                  <div class="w-11 h-11 rounded-2xl bg-mint flex items-center justify-center text-2xl shadow-md">🦶</div>
                  <div>
                    <h1 class="text-xl font-extrabold tracking-tight">PodoGestor <span class="text-teal-300">Pro</span></h1>
                    <p class="text-xs text-teal-200">MySQL • TiDB Cloud</p>
                  </div>
                </div>

                <h2 class="text-lg font-bold leading-snug mb-2">Banco de dados MySQL</h2>
                <p class="text-xs text-teal-100/90 leading-relaxed mb-6">
                  Os registros são armazenados exclusivamente no MySQL. CSV disponível para importação e exportação.
                </p>

                <div class="rounded-2xl p-4 border border-white/20 bg-white/10 mb-6" aria-live="polite">
                  <div class="text-xs font-bold uppercase tracking-wider text-teal-200 mb-2" id="pg-db-status">${connected?'● MYSQL CONECTADO':'● CONEXÃO MYSQL'}</div>
                  <p class="text-xs text-white/90 mb-3 break-words" id="pg-db-detail">${esc(CsvFileEngine.connectionMessage)}</p>
                  <button id="pg-db-test" type="button" data-pg-click="a8" class="w-full py-2.5 px-3 rounded-xl font-bold text-xs bg-mint hover:bg-teal-400 text-white disabled:opacity-50">
                    ${CsvFileEngine.checking?'Verificando...':'Testar conexão'}
                  </button>
                  <p class="text-[11px] text-white/80 mt-3">Acesse pelo endereço HTTPS do Render. O banco fica protegido no servidor.</p>
                </div>
              </div>

            </div>
            <!-- Coluna Formulário de Autenticação -->
            <div class="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
              <div class="max-w-md w-full mx-auto">
                <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-mint-soft text-petrol text-xs font-semibold mb-3">
                  🔒 Autenticação segura • V4
                </span>
                <h2 class="text-2xl font-extrabold text-slate-900 mb-1">Acessar o Sistema</h2>
                <p class="text-sm text-slate-500 mb-6">
                  As credenciais são validadas diretamente em <code class="text-petrol font-semibold">usuarios</code>.
                </p>

                <form data-pg-submit="a9" class="space-y-4">
                  <div>
                    <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">E-mail Corporativo</label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value="${esc(rememberedEmail)}"
                      placeholder="seu.email@podogestor.com.br"
                      class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-petrol focus:ring-2 focus:ring-petrol/20 outline-none"
                    />
                  </div>

                  <div>
                    <div class="flex items-center justify-between mb-1.5">
                      <label class="block text-xs font-bold text-slate-700 uppercase">Senha de Acesso</label>
                      <button type="button" data-pg-click="a10" class="text-xs font-semibold text-mint hover:text-petrol">
                        Esqueci minha senha
                      </button>
                    </div>
                    <div class="relative">
                      <input
                        id="login-password"
                        type="password"
                        required
                        placeholder="••••••••"
                        class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-12 text-sm focus:border-petrol focus:ring-2 focus:ring-petrol/20 outline-none"
                      />
                      <button
                        type="button"
                        data-pg-click="a11"
                        class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-800 font-semibold"
                      >
                        Ver
                      </button>
                    </div>
                  </div>

                  <div class="flex items-center justify-between">
                    <label class="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input id="login-remember" type="checkbox" ${rememberedEmail ? 'checked' : ''} class="rounded text-petrol focus:ring-petrol" />
                      <span>Lembrar meu e-mail neste navegador</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    class="w-full py-3 px-4 rounded-xl bg-petrol hover:bg-petrol-light text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2"
                  >
                    <span>Entrar no PodoGestor Pro</span>
                    <span>→</span>
                  </button>
                </form>

                <div class="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>Fonte: <strong>MySQL</strong></span>
                  ${pgThemeTrigger()}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    function fillDemoLogin(email, pass) {
      const emailEl = document.getElementById('login-email');
      const passEl = document.getElementById('login-password');
      if (emailEl) emailEl.value = email;
      if (passEl) passEl.value = pass;
    }

    function togglePasswordVisibility(inputId, btn) {
      const input = document.getElementById(inputId);
      if (!input) return;
      if (input.type === 'password') {
        input.type = 'text';
        btn.textContent = 'Ocultar';
      } else {
        input.type = 'password';
        btn.textContent = 'Ver';
      }
    }

    function updateConnectionPanel(){
      const label=document.getElementById('pg-db-status'), detail=document.getElementById('pg-db-detail'), btn=document.getElementById('pg-db-test');
      if(label)label.textContent=CsvFileEngine.checking?'● VERIFICANDO':CsvFileEngine.connected?'● MYSQL CONECTADO':'● MYSQL NÃO CONECTADO';
      if(detail)detail.textContent=CsvFileEngine.connectionMessage;
      if(btn){btn.disabled=CsvFileEngine.checking;btn.textContent=CsvFileEngine.checking?'Verificando...':'Testar conexão';}
    }
    async function handleConnectCsvFromLogin() {
      const ok=await CsvFileEngine.tryAutoRestoreConnection();
      showToast(CsvFileEngine.connectionMessage,ok?'success':'error');
    }

    async function handleLoginSubmit(e) {
      e.preventDefault();
      const button=e.target.querySelector('button[type="submit"]');
      if(button)button.disabled=true;
      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const password = document.getElementById('login-password').value;
      const remember = document.getElementById('login-remember').checked;

      let user;try{user=await api('/api/login','POST',{email,password});CsvFileEngine.connected=true;}
      catch(err){showToast(err.message,'error');await CsvFileEngine.tryAutoRestoreConnection();return;}
      finally{if(button)button.disabled=false;}
      if (remember) {
        safeStorage.setItem('podogestor_remember_email', email);
      } else {
        safeStorage.removeItem('podogestor_remember_email');
      }

      AppState.currentUser = user;
      pgThemeLoadForUser();

      showToast(`Bem-vindo(a), ${user.nome}!`, 'success');
      await navigateTo('agenda');
    }

    function clearLocalSession(){
      AppState.currentUser=null;AppState.selectedPatientId=null;AppState.patientProfileTab='dados';AppState.activeTab='agenda';
      CsvFileEngine.cache={};CsvFileEngine.baseline={};closeModal();pgThemeLoadForUser();renderApp();
    }
    async function handleLogout(){await api('/api/logout','POST',{});clearLocalSession();}
    function openForgotPasswordModal(){showToast('Solicite a redefinição ao administrador.','warning');}
    function openChangeMyPasswordModal() {
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-bold text-slate-900">Alterar Minha Senha</h3>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
          </div>
          <form data-pg-submit="a13" class="space-y-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Senha Atual</label>
              <input id="cp-old" type="password" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Nova Senha (mín. 12 caracteres)</label>
              <input id="cp-new" type="password" minlength="12" maxlength="256" autocomplete="new-password" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border text-xs font-semibold">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-petrol text-white text-xs font-bold">Salvar</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleChangeMyPasswordSubmit(e) {
      e.preventDefault();
      const oldPass = document.getElementById('cp-old').value;
      const newPass = document.getElementById('cp-new').value;
      try{await api('/api/password','POST',{oldPass,newPass});}catch(e){showToast(e.message,'error');return;}
      closeModal();
      showToast('Senha alterada com sucesso!', 'success');
    }

    // ----------------------------------------------------------------------------
    // 10. SHELL PRINCIPAL DO SISTEMA (LAYOUT FIEL À IMAGEM DE REFERÊNCIA)
    // ----------------------------------------------------------------------------
    function renderApp() {
      const root = document.getElementById('app-root');
      if (!AppState.currentUser) {
        root.innerHTML = renderLoginScreen();
        return;
      }

      const user = AppState.currentUser;
      const roleInfo = ROLES[user.perfil] || ROLES.PODOLOGIST;
      const allowedNav = NAV_ITEMS.filter((item) => roleInfo.tabs.includes(item.id));
      const connected = CsvFileEngine.isConnected();

      let mainViewHTML = '';
      if (AppState.isLoadingScreen) {
        mainViewHTML = `
          <div class="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
            <div class="inline-block w-8 h-8 border-4 border-petrol border-t-transparent rounded-full animate-spin mb-3"></div>
            <p class="text-sm font-bold text-slate-800">Consultando tabelas MySQL...</p>
            <p class="text-xs text-slate-500 mt-1">Sincronizando dados atualizados antes de exibir a tela.</p>
          </div>
        `;
      } else {
        switch (AppState.activeTab) {
          case 'dashboard': mainViewHTML = renderDashboardView(); break;
          case 'agenda': mainViewHTML = renderAgendaView(); break;
          case 'pacientes': mainViewHTML = renderPatientsView(); break;
          case 'prontuario': mainViewHTML = renderPepView(); break;
          case 'financeiro': mainViewHTML = renderFinancialView(); break;
          case 'estoque': mainViewHTML = renderInventoryView(); break;
          case 'profissionais': mainViewHTML = renderProfessionalsView(); break;
          case 'relatorios': mainViewHTML = renderReportsView(); break;
          case 'configuracoes': mainViewHTML = renderSettingsView(); break;
          default: mainViewHTML = renderAgendaView();
        }
      }

      root.innerHTML = `
        <div class="min-h-screen flex flex-col lg:flex-row bg-slate-50">
          <!-- Sidebar Desktop -->
          <aside class="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-petrol text-white shadow-xl z-30">
            <div class="p-5 border-b border-white/10 flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-mint flex items-center justify-center text-xl shadow">🦶</div>
              <div>
                <div class="font-extrabold text-base tracking-tight">PodoGestor <span class="text-teal-300">Pro</span></div>
                <div class="text-[11px] text-teal-200">MySQL • TiDB Cloud</div>
              </div>
            </div>

            <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              ${allowedNav.map((item) => {
                const active = AppState.activeTab === item.id;
                return `
                  <button
                    data-pg-click="a14" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}"
                    class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                      active ? 'bg-mint text-white shadow-sm' : 'text-teal-100 hover:bg-white/10 hover:text-white'
                    }"
                  >
                    <span class="text-base">${item.icon}</span>
                    <span>${esc(item.label)}</span>
                  </button>
                `;
              }).join('')}
            </nav>

            <div class="p-4 border-t border-white/10 bg-petrol-dark/60 space-y-2.5">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-full bg-mint/30 border border-teal-300/40 flex items-center justify-center font-bold text-sm">
                  ${esc(user.nome.charAt(0))}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold truncate">${esc(user.nome)}</div>
                  <span class="inline-block text-[10px] px-2 py-0.5 rounded-full ${roleInfo.badge}">${esc(roleInfo.label)}</span>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-1.5 pt-1">
                <button data-pg-click="a15" class="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold">
                  🔑 Senha
                </button>
                <button data-pg-click="a16" class="py-1.5 px-2 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-[11px] font-semibold">
                  Sair
                </button>
              </div>
            </div>
          </aside>

          <!-- Mobile Drawer -->
          ${AppState.mobileMenuOpen ? `
            <div class="fixed inset-0 z-40 lg:hidden flex">
              <div class="fixed inset-0 bg-slate-900/60" data-pg-click="a17"></div>
              <div class="relative w-72 max-w-xs bg-petrol text-white flex flex-col z-50">
                <div class="p-4 border-b border-white/10 flex items-center justify-between">
                  <span class="font-extrabold">PodoGestor Pro</span>
                  <button data-pg-click="a17" class="p-1 text-white">✕</button>
                </div>
                <nav class="flex-1 p-3 space-y-1 overflow-y-auto">
                  ${allowedNav.map((item) => `
                    <button data-pg-click="a14" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${AppState.activeTab === item.id ? 'bg-mint text-white' : 'text-teal-100'}">
                      <span>${item.icon}</span><span>${esc(item.label)}</span>
                    </button>
                  `).join('')}
                </nav>
                <div class="p-4 border-t border-white/10 flex gap-2">
                  <button data-pg-click="a15" class="flex-1 py-2 rounded-xl bg-white/10 text-xs font-semibold">Alterar Senha</button>
                  <button data-pg-click="a16" class="flex-1 py-2 rounded-xl bg-rose-600 text-xs font-semibold">Sair</button>
                </div>
              </div>
            </div>
          ` : ''}

          <!-- Conteúdo Principal -->
          <div class="flex-1 lg:pl-64 flex flex-col min-w-0">
            <!-- Barra Superior -->
            <header class="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 shadow-2xs">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <button data-pg-click="a18" class="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700">
                    ☰
                  </button>
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="text-sm sm:text-base font-extrabold text-slate-900">
                        ${esc(NAV_ITEMS.find((n) => n.id === AppState.activeTab)?.label || 'PodoGestor Pro')}
                      </span>
                      <span class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                        Homologação
                      </span>
                    </div>
                    <p class="text-[11px] text-slate-500">${esc(CsvFileEngine.lastOperation)}</p>
                  </div>
                </div>

                <div class="flex items-center gap-2 flex-wrap">
                  ${pgThemeTrigger()}
                  <button
                    data-pg-click="a19"
                    title="Recarregar dados diretamente do MySQL"
                    class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                  >
                    <span>🔄</span>
                    <span class="hidden sm:inline">Reler MySQL</span>
                  </button>

                  ${connected ? `
                    <div class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                      <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Banco: <strong>${esc(CsvFileEngine.folderName)}</strong></span>
                      <button data-pg-click="a20" class="underline text-emerald-700 hover:text-emerald-950 ml-1">Testar</button>
                    </div>
                  ` : `
                    <button
                      data-pg-click="a20"
                      class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <span>📂</span>
                      <span>Testar conexão</span>
                    </button>
                  `}
                </div>
              </div>
            </header>

            <main class="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
              ${mainViewHTML}
            </main>
          </div>
        </div>
      `;
    }

    async function handleConnectCsvInApp() {
      const ok=await CsvFileEngine.tryAutoRestoreConnection();showToast(CsvFileEngine.connectionMessage,ok?'success':'error');if(ok)await navigateTo(AppState.activeTab,true);else renderApp();
    }

    // ----------------------------------------------------------------------------
    // 11. AGENDA CLÍNICA (POR DIA E SEMANA — LAYOUT IDÊNTICO À IMAGEM ANEXADA)
    // ----------------------------------------------------------------------------
    function renderAgendaView() {
      const agendamentos = CsvFileEngine.cache.agendamentos || [];
      const pacientes = CsvFileEngine.cache.pacientes || [];
      const servicos = CsvFileEngine.cache.servicos || [];
      const usuarios = CsvFileEngine.cache.usuarios || [];
      const podologos = usuarios.filter((u) => (u.perfil === 'PODOLOGIST' || u.perfil === 'ADMIN') && u.ativo === 'true');

      const filtered = agendamentos.filter((ag) => {
        if (AppState.agendaProfFilter !== 'ALL' && ag.profissional_id !== AppState.agendaProfFilter) return false;
        if (AppState.agendaStatusFilter !== 'ALL' && ag.status !== AppState.agendaStatusFilter) return false;
        if (AppState.agendaSearch.trim()) {
          const pac = pacientes.find((p) => p.id === ag.paciente_id);
          const q = AppState.agendaSearch.toLowerCase();
          const matchPac = pac && (pac.nome.toLowerCase().includes(q) || pac.cpf.includes(q) || pac.telefone.includes(q));
          const matchObs = (ag.observacoes || '').toLowerCase().includes(q);
          if (!matchPac && !matchObs) return false;
        }
        return true;
      });

      const slots = [];
      for (let mins = 8 * 60; mins < 19 * 60; mins += 30) {
        slots.push(minutesToTime(mins));
      }

      let scheduleBodyHTML = '';

      if (AppState.agendaView === 'day') {
        const dayItems = filtered.filter((a) => a.data === AppState.agendaDate);
        scheduleBodyHTML = `
          <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div class="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span class="text-sm font-bold text-slate-800">Grade Diária — ${formatDateBR(AppState.agendaDate)}</span>
              <span class="text-xs text-slate-500">Clique em um horário livre para agendar imediatamente</span>
            </div>
            <div class="divide-y divide-slate-100">
              ${slots.map((slotTime) => {
                const slotStart = timeToMinutes(slotTime);
                const slotEnd = slotStart + 30;
                const overlapping = dayItems.filter((ag) => {
                  const s = timeToMinutes(ag.hora_inicio);
                  const e = timeToMinutes(ag.hora_fim);
                  return s < slotEnd && e > slotStart;
                });

                return `
                  <div class="grid grid-cols-12 min-h-[62px] hover:bg-slate-50/70 transition">
                    <div class="col-span-3 sm:col-span-2 p-3 border-r border-slate-100 flex items-center justify-center font-bold text-xs sm:text-sm text-slate-600 tabular-nums bg-slate-50/40">
                      ${slotTime}
                    </div>
                    <div class="col-span-9 sm:col-span-10 p-2 flex flex-col sm:flex-row flex-wrap gap-2 items-stretch sm:items-center">
                      ${overlapping.map((ag) => {
                        const pac = pacientes.find((p) => p.id === ag.paciente_id);
                        const prof = usuarios.find((u) => u.id === ag.profissional_id);
                        const srv = servicos.find((s) => s.id === ag.servico_id);
                        const st = STATUS_CONFIG[ag.status] || STATUS_CONFIG.AGENDADA;
                        const isBlock = ag.tipo === 'BLOQUEIO';
                        return `
                          <div
                            data-pg-click="a21" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}"
                            class="flex-1 min-w-[230px] cursor-pointer rounded-xl p-2.5 shadow-2xs hover:shadow transition ${st.card}"
                          >
                            <div class="flex items-center justify-between gap-2">
                              <span class="text-xs font-extrabold tabular-nums">${esc(ag.hora_inicio)}–${esc(ag.hora_fim)}</span>
                              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.badge}">${st.label}</span>
                            </div>
                            <div class="font-bold text-xs sm:text-sm mt-1 truncate">
                              ${isBlock ? `🔒 Bloqueio: ${esc(ag.observacoes || 'Indisponível')}` : esc(pac ? pac.nome : 'Paciente')}
                            </div>
                            <div class="text-[11px] opacity-80 truncate">
                              ${isBlock ? '' : `${esc(srv ? srv.nome : '')} • `}<strong>${esc(prof ? prof.nome : '')}</strong> (${esc(ag.sala)})
                            </div>
                          </div>
                        `;
                      }).join('')}
                      <button
                        data-pg-click="a22" data-pg-click-args="${esc(JSON.stringify([String(AppState.agendaDate),String(slotTime)]))}"
                        class="px-3 py-1.5 rounded-xl border border-dashed border-slate-300 hover:border-mint hover:bg-mint-soft/60 text-xs font-semibold text-slate-500 hover:text-petrol transition"
                      >
                        + Agendar ${slotTime}
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else if (AppState.agendaView === 'week') {
        // 7 colunas idênticas à imagem de referência (de D-1 até D+5 a partir da data selecionada)
        const weekDays = Array.from({ length: 7 }, (_, i) => addDaysISO(AppState.agendaDate, i - 1));
        scheduleBodyHTML = `
          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
            ${weekDays.map((dIso) => {
              const items = filtered.filter((a) => a.data === dIso).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
              const isSelected = dIso === AppState.agendaDate;
              return `
                <div class="bg-white rounded-2xl border ${isSelected ? 'border-petrol ring-2 ring-petrol/15' : 'border-slate-200'} p-3.5 flex flex-col min-h-[290px] shadow-2xs">
                  <div class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
                    <span class="text-xs font-extrabold ${isSelected ? 'text-petrol' : 'text-slate-700'} tabular-nums">${formatDateBR(dIso)}</span>
                    <button data-pg-click="a23" data-pg-click-args="${esc(JSON.stringify([String(dIso)]))}" class="text-xs font-bold text-mint hover:text-petrol transition">+ Novo</button>
                  </div>
                  <div class="space-y-2 flex-1 flex flex-col">
                    ${items.length === 0 ? `
                      <div class="flex-1 flex items-center justify-center">
                        <span class="text-[11px] text-slate-400 font-medium">Livre</span>
                      </div>
                    ` : items.map((ag) => {
                      const pac = pacientes.find((p) => p.id === ag.paciente_id);
                      const st = STATUS_CONFIG[ag.status] || STATUS_CONFIG.AGENDADA;
                      return `
                        <div data-pg-click="a21" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="p-2.5 rounded-xl cursor-pointer text-xs hover:shadow-xs transition ${st.card}">
                          <div class="font-extrabold tabular-nums">${esc(ag.hora_inicio)} - ${esc(ag.hora_fim)}</div>
                          <div class="font-bold truncate mt-0.5">${ag.tipo === 'BLOQUEIO' ? '🔒 Bloqueio' : esc(pac ? pac.nome : '')}</div>
                          <div class="text-[10px] opacity-80 mt-0.5">${st.label}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else {
        const sorted = [...filtered].sort((a, b) => `${a.data} ${a.hora_inicio}`.localeCompare(`${b.data} ${b.hora_inicio}`));
        scheduleBodyHTML = `
          <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
            <table class="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr class="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th class="p-3.5">Data / Horário</th>
                  <th class="p-3.5">Paciente / Tipo</th>
                  <th class="p-3.5">Procedimento</th>
                  <th class="p-3.5">Profissional / Sala</th>
                  <th class="p-3.5">Status</th>
                  <th class="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${sorted.length === 0 ? `
                  <tr><td colspan="6" class="p-8 text-center text-slate-500">Nenhum registro encontrado em agendamentos para os filtros selecionados.</td></tr>
                ` : sorted.map((ag) => {
                  const pac = pacientes.find((p) => p.id === ag.paciente_id);
                  const prof = usuarios.find((u) => u.id === ag.profissional_id);
                  const srv = servicos.find((s) => s.id === ag.servico_id);
                  const st = STATUS_CONFIG[ag.status] || STATUS_CONFIG.AGENDADA;
                  return `
                    <tr class="hover:bg-slate-50">
                      <td class="p-3.5 font-bold tabular-nums whitespace-nowrap">${formatDateBR(ag.data)} • ${esc(ag.hora_inicio)}–${esc(ag.hora_fim)}</td>
                      <td class="p-3.5 font-semibold text-slate-900">${ag.tipo === 'BLOQUEIO' ? '🔒 Bloqueio de Horário' : esc(pac ? pac.nome : '—')}</td>
                      <td class="p-3.5 text-slate-600">${ag.tipo === 'BLOQUEIO' ? esc(ag.observacoes) : esc(srv ? srv.nome : '—')}</td>
                      <td class="p-3.5 text-slate-600">${esc(prof ? prof.nome : '—')} (${esc(ag.sala)})</td>
                      <td class="p-3.5"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${st.badge}">${st.label}</span></td>
                      <td class="p-3.5 text-right">
                        <button data-pg-click="a21" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="px-3 py-1.5 rounded-lg bg-petrol/10 hover:bg-petrol hover:text-white text-petrol font-bold text-xs transition">
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      }

      return `
        <div class="space-y-4">
          <!-- Toolbar da Agenda -->
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2 flex-wrap">
                <button data-pg-click="a24" class="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">◀</button>
                <input type="date" value="${esc(AppState.agendaDate)}" data-pg-change="a25" class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800" />
                <button data-pg-click="a26" class="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">▶</button>
                <button data-pg-click="a27" class="px-3 py-2 rounded-xl bg-mint-soft text-petrol text-xs font-bold hover:bg-mint hover:text-white transition">Hoje</button>
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                  <button data-pg-click="a28" class="px-3 py-1.5 rounded-lg transition ${AppState.agendaView === 'day' ? 'bg-white text-petrol shadow-2xs' : 'text-slate-600'}">Dia</button>
                  <button data-pg-click="a29" class="px-3 py-1.5 rounded-lg transition ${AppState.agendaView === 'week' ? 'bg-white text-petrol shadow-2xs' : 'text-slate-600'}">Semana</button>
                  <button data-pg-click="a30" class="px-3 py-1.5 rounded-lg transition ${AppState.agendaView === 'list' ? 'bg-white text-petrol shadow-2xs' : 'text-slate-600'}">Lista Completa</button>
                </div>

                <button data-pg-click="a31" class="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold">
                  🔒 Bloquear Horário
                </button>
                <button data-pg-click="a32" class="px-4 py-2 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold shadow-xs">
                  + Novo Agendamento
                </button>
              </div>
            </div>

            <!-- Filtros -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
              <input
                type="text"
                value="${esc(AppState.agendaSearch)}"
                data-pg-input="a33"
                placeholder="Buscar paciente por nome, CPF ou telefone..."
                class="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select data-pg-change="a34" class="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold">
                <option value="ALL">Todos os Profissionais</option>
                ${podologos.map((p) => `<option value="${esc(p.id)}" ${AppState.agendaProfFilter === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
              </select>
              <select data-pg-change="a35" class="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold">
                <option value="ALL">Todos os Status</option>
                ${Object.keys(STATUS_CONFIG).map((stKey) => `<option value="${esc(stKey)}" ${AppState.agendaStatusFilter === stKey ? 'selected' : ''}>${STATUS_CONFIG[stKey].label}</option>`).join('')}
              </select>
            </div>
          </div>

          ${scheduleBodyHTML}
        </div>
      `;
    }

    // ----------------------------------------------------------------------------
    // 12. DASHBOARD EXECUTIVO
    // ----------------------------------------------------------------------------
    function renderDashboardView() {
      const agendamentos = CsvFileEngine.cache.agendamentos || [];
      const pacientes = CsvFileEngine.cache.pacientes || [];
      const financeiro = CsvFileEngine.cache.financeiro || [];
      const estoque = CsvFileEngine.cache.estoque || [];
      const servicos = CsvFileEngine.cache.servicos || [];
      const usuarios = CsvFileEngine.cache.usuarios || [];

      const today = getTodayISO();
      const monthPrefix = today.substring(0, 7);

      const consultasHoje = agendamentos.filter((a) => a.data === today && a.tipo === 'CONSULTA' && a.status !== 'CANCELADA');
      const consultasMes = agendamentos.filter((a) => a.data.startsWith(monthPrefix) && a.tipo === 'CONSULTA');
      const concluidasMes = consultasMes.filter((a) => a.status === 'CONCLUIDA').length;
      const faltasMes = consultasMes.filter((a) => a.status === 'NAO_COMPARECEU').length;
      const taxaComparecimento = concluidasMes + faltasMes > 0
        ? Math.round((concluidasMes / (concluidasMes + faltasMes)) * 100)
        : 100;

      const pacientesAtivos = pacientes.filter((p) => p.status === 'ATIVO').length;
      const faturamentoDia = financeiro
        .filter((f) => f.tipo === 'RECEITA' && f.status === 'PAGO' && f.data_pagamento === today)
        .reduce((acc, f) => acc + (parseFloat(f.valor) || 0), 0);
      const faturamentoMes = financeiro
        .filter((f) => f.tipo === 'RECEITA' && f.status === 'PAGO' && f.data_pagamento.startsWith(monthPrefix))
        .reduce((acc, f) => acc + (parseFloat(f.valor) || 0), 0);
      const pendentesReceber = financeiro
        .filter((f) => f.tipo === 'RECEITA' && f.status === 'PENDENTE')
        .reduce((acc, f) => acc + (parseFloat(f.valor) || 0), 0);

      const estoqueCritico = estoque.filter((e) => (parseFloat(e.quantidade_atual) || 0) <= (parseFloat(e.estoque_minimo) || 0));

      return `
        <div class="space-y-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>CONSULTAS HOJE</span>
                <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-mono text-[10px]">agendamentos</span>
              </div>
              <div class="text-3xl font-extrabold text-slate-900 tabular-nums">${consultasHoje.length}</div>
              <p class="text-xs text-slate-500 mt-1">${consultasHoje.filter((c) => c.status === 'CONFIRMADA').length} confirmadas para hoje</p>
            </div>

            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>FATURAMENTO DO MÊS</span>
                <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px]">financeiro</span>
              </div>
              <div class="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">${formatCurrencyBRL(faturamentoMes)}</div>
              <p class="text-xs text-slate-500 mt-1">Hoje: <strong>${formatCurrencyBRL(faturamentoDia)}</strong> • A receber: ${formatCurrencyBRL(pendentesReceber)}</p>
            </div>

            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>PACIENTES ATIVOS</span>
                <span class="px-2 py-0.5 rounded-full bg-mint-soft text-petrol font-mono text-[10px]">pacientes</span>
              </div>
              <div class="text-3xl font-extrabold text-petrol tabular-nums">${pacientesAtivos}</div>
              <p class="text-xs text-slate-500 mt-1">${pacientes.filter((p) => p.diabetico === 'true').length} em acompanhamento pé diabético</p>
            </div>

            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>COMPARECIMENTO</span>
                <span class="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">Indicador</span>
              </div>
              <div class="text-3xl font-extrabold text-slate-900 tabular-nums">${taxaComparecimento}%</div>
              <p class="text-xs text-slate-500 mt-1">${concluidasMes} concluídas • ${faltasMes} faltas no mês</p>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div class="flex items-center justify-between mb-4">
                <div>
                  <h3 class="text-base font-bold text-slate-900">Agenda de Hoje (${formatDateBR(today)})</h3>
                  <p class="text-xs text-slate-500">Consumido de <code class="text-petrol">agendamentos</code></p>
                </div>
                <button data-pg-click="a32" class="px-3.5 py-2 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold">
                  + Novo Agendamento
                </button>
              </div>

              ${consultasHoje.length === 0 ? `
                <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  Nenhuma consulta agendada para hoje.
                </div>
              ` : `
                <div class="space-y-2.5">
                  ${consultasHoje
                    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
                    .map((ag) => {
                      const pac = pacientes.find((p) => p.id === ag.paciente_id);
                      const prof = usuarios.find((u) => u.id === ag.profissional_id);
                      const srv = servicos.find((s) => s.id === ag.servico_id);
                      const st = STATUS_CONFIG[ag.status] || STATUS_CONFIG.AGENDADA;
                      return `
                        <div class="p-3.5 rounded-xl border border-slate-200 hover:border-petrol/40 flex flex-wrap items-center justify-between gap-3 transition">
                          <div class="flex items-center gap-3">
                            <div class="px-2.5 py-1.5 rounded-lg bg-petrol/10 text-petrol font-extrabold text-xs tabular-nums">
                              ${esc(ag.hora_inicio)} - ${esc(ag.hora_fim)}
                            </div>
                            <div>
                              <div class="font-bold text-sm text-slate-900 flex items-center gap-2">
                                <span>${esc(pac ? pac.nome : 'Paciente')}</span>
                                ${pac && pac.diabetico === 'true' ? '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">Pé Diabético</span>' : ''}
                              </div>
                              <div class="text-xs text-slate-500">
                                ${esc(srv ? srv.nome : '')} • Prof.: <strong>${esc(prof ? prof.nome : '')}</strong> (${esc(ag.sala)})
                              </div>
                            </div>
                          </div>
                          <div class="flex items-center gap-2">
                            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${st.badge}">${st.label}</span>
                            <button data-pg-click="a21" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700">
                              Gerenciar
                            </button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                </div>
              `}
            </div>

            <div class="space-y-4">
              <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                <h3 class="text-sm font-bold text-slate-900 mb-3 flex items-center justify-between">
                  <span>⚠️ Alertas de Estoque Mínimo</span>
                  <span class="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">${estoqueCritico.length}</span>
                </h3>
                ${estoqueCritico.length === 0 ? `
                  <p class="text-xs text-slate-500">Todos os insumos estão acima do estoque mínimo.</p>
                ` : `
                  <div class="space-y-2">
                    ${estoqueCritico.map((item) => `
                      <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
                        <div class="font-bold text-rose-950">${esc(item.nome)}</div>
                        <div class="text-rose-800 mt-0.5">Atual: <strong>${esc(item.quantidade_atual)} ${esc(item.unidade_medida)}</strong> (Mín.: ${esc(item.estoque_minimo)})</div>
                      </div>
                    `).join('')}
                  </div>
                `}
              </div>

              <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                <h3 class="text-sm font-bold text-slate-900 mb-2">🗂️ Tabelas MySQL</h3>
                <div class="space-y-1.5 text-xs">
                  ${Object.keys(CSV_SCHEMAS).filter(canRead).map((k) => `
                    <div class="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                      <span class="font-mono text-slate-700">${CSV_SCHEMAS[k].path}</span>
                      <span class="font-bold text-petrol tabular-nums">${(CsvFileEngine.cache[k] || []).length} reg.</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // ----------------------------------------------------------------------------
    // 13. MODAIS DE AGENDAMENTO E BLOQUEIO
    // ----------------------------------------------------------------------------
    async function openAppointmentModal(prefillDate = null, prefillTime = null) {
      await CsvFileEngine.readTables(['agendamentos', 'pacientes', 'servicos', 'usuarios']);
      const pacientes = (CsvFileEngine.cache.pacientes || []).filter((p) => p.status === 'ATIVO');
      const servicos = (CsvFileEngine.cache.servicos || []).filter((s) => s.ativo === 'true');
      const podologos = (CsvFileEngine.cache.usuarios || []).filter((u) => (u.perfil === 'PODOLOGIST' || u.perfil === 'ADMIN') && u.ativo === 'true');
      const dateVal = prefillDate || AppState.agendaDate || getTodayISO();
      const timeVal = prefillTime || '09:00';

      openModal(`
        <div class="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-auto">
          <div class="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">Novo Agendamento Podológico</h3>
              <p class="text-xs text-slate-500">Gravação imediata em <code class="text-petrol font-semibold">agendamentos</code></p>
            </div>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
          </div>

          <form data-pg-submit="a36" class="space-y-3.5">
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-xs font-bold text-slate-700">Paciente *</label>
                <button type="button" data-pg-click="a37" class="text-xs font-bold text-mint hover:text-petrol">
                  + Cadastrar paciente rápido
                </button>
              </div>
              <select id="ag-paciente" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Selecione um paciente...</option>
                ${pacientes.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)} (${esc(p.telefone)})</option>`).join('')}
              </select>

              <div id="quick-patient-box" class="hidden mt-2.5 p-3 rounded-xl bg-mint-soft/70 border border-mint/30 space-y-2">
                <div class="text-xs font-bold text-petrol">Novo Paciente Rápido (pacientes)</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input id="qp-nome" type="text" placeholder="Nome completo *" class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                  <input id="qp-telefone" type="text" placeholder="Telefone / WhatsApp *" class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                  <input id="qp-cpf" type="text" placeholder="CPF" class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
                  <label class="${canClinical()?'inline-flex':'hidden'} items-center gap-1.5 text-xs font-semibold text-slate-700 px-2">
                    <input id="qp-diabetico" type="checkbox" /> Paciente Diabético
                  </label>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Profissional Podólogo *</label>
                <select id="ag-profissional" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  ${podologos.map((u) => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Procedimento / Serviço *</label>
                <select id="ag-servico" required data-pg-change="a38" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  ${servicos.map((s) => `<option value="${esc(s.id)}" data-valor="${esc(s.valor)}" data-dur="${esc(s.duracao_min)}">${esc(s.nome)} (${esc(s.duracao_min)}min • ${formatCurrencyBRL(s.valor)})</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Data *</label>
                <input id="ag-data" type="date" required value="${esc(dateVal)}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Hora Início *</label>
                <input id="ag-hora" type="time" required value="${esc(timeVal)}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Sala / Consultório *</label>
                <select id="ag-sala" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="Consultório 01">Consultório 01</option>
                  <option value="Consultório 02">Consultório 02</option>
                  <option value="Sala Laser & Órtese">Sala Laser & Órtese</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Status Inicial</label>
                <select id="ag-status" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="AGENDADA">Agendada</option>
                  <option value="CONFIRMADA">Confirmada</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Valor Previsto (R$)</label>
                <input id="ag-valor" type="number" step="0.01" value="${esc(servicos[0] ? servicos[0].valor : '140.00')}" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Observações Clínicas / Recepção</label>
              <textarea id="ag-obs" rows="2" placeholder="Queixa informada no agendamento..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
            </div>

            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">Cancelar</button>
              <button type="submit" class="px-5 py-2 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold shadow">
                💾 Gravar Agendamento
              </button>
            </div>
          </form>
        </div>
      `);
    }

    function toggleQuickPatientInline() {
      const box = document.getElementById('quick-patient-box');
      if (box) box.classList.toggle('hidden');
    }

    function updateAgendamentoValorPreview() {
      const sel = document.getElementById('ag-servico');
      const valInput = document.getElementById('ag-valor');
      if (!sel || !valInput) return;
      const opt = sel.options[sel.selectedIndex];
      if (opt && opt.dataset.valor) valInput.value = opt.dataset.valor;
    }

    async function handleCreateAppointmentSubmit(e) {
      e.preventDefault();
      const agendamentos = await CsvFileEngine.readTable('agendamentos');
      const pacientes = await CsvFileEngine.readTable('pacientes');
      const servicos = await CsvFileEngine.readTable('servicos');

      let pacienteId = document.getElementById('ag-paciente').value;
      const quickBox = document.getElementById('quick-patient-box');
      const isQuickOpen = quickBox && !quickBox.classList.contains('hidden');

      if (!pacienteId && isQuickOpen) {
        const qpNome = document.getElementById('qp-nome').value.trim();
        const qpTel = document.getElementById('qp-telefone').value.trim();
        if (!qpNome || !qpTel) {
          showToast('Informe o nome e telefone do novo paciente.', 'error');
          return;
        }
        const newPac = {
          id: uid('PAC'),
          nome: qpNome,
          cpf: document.getElementById('qp-cpf').value.trim(),
          data_nascimento: '',
          sexo: '',
          telefone: qpTel,
          email: '',
          endereco: '',
          diabetico: document.getElementById('qp-diabetico').checked ? 'true' : 'false',
          hipertenso: 'false',
          anticoagulante: 'false',
          alergias: '',
          medicamentos: '',
          observacoes_clinicas: 'Cadastro rápido via agenda.',
          consentimento_lgpd: 'false',
          status: 'ATIVO',
          criado_em: new Date().toISOString()
        };
        pacientes.push(newPac);
        await CsvFileEngine.writeTable('pacientes', pacientes);
        pacienteId = newPac.id;
      }

      if (!pacienteId) {
        showToast('Selecione um paciente ou preencha o cadastro rápido.', 'error');
        return;
      }

      const profId = document.getElementById('ag-profissional').value;
      const srvId = document.getElementById('ag-servico').value;
      const data = document.getElementById('ag-data').value;
      const horaInicio = document.getElementById('ag-hora').value;
      const sala = document.getElementById('ag-sala').value;
      const status = document.getElementById('ag-status').value;
      const valor = parseFloat(document.getElementById('ag-valor').value || '0').toFixed(2);
      const obs = document.getElementById('ag-obs').value.trim();

      const srv = servicos.find((s) => s.id === srvId);
      const duracao = srv ? parseInt(srv.duracao_min, 10) || 45 : 45;
      const startMins = timeToMinutes(horaInicio);
      const endMins = startMins + duracao;
      const horaFim = minutesToTime(endMins);

      const conflict = agendamentos.find((ag) => {
        if (ag.data !== data || ag.status === 'CANCELADA') return false;
        const s = timeToMinutes(ag.hora_inicio);
        const e = timeToMinutes(ag.hora_fim);
        const overlaps = startMins < e && endMins > s;
        if (!overlaps) return false;
        return ag.profissional_id === profId || ag.sala === sala;
      });

      if (conflict) {
        showToast(`Conflito de horário! Já existe agendamento (${conflict.hora_inicio}–${conflict.hora_fim}) para este profissional ou sala.`, 'error');
        return;
      }

      const novoAg = {
        id: uid('AGD'),
        tipo: 'CONSULTA',
        paciente_id: pacienteId,
        profissional_id: profId,
        servico_id: srvId,
        unidade: 'Unidade Matriz - Jardins',
        sala,
        data,
        hora_inicio: horaInicio,
        hora_fim: horaFim,
        status,
        valor,
        motivo_cancelamento: '',
        observacoes: obs,
        criado_em: new Date().toISOString()
      };

      agendamentos.push(novoAg);
      await CsvFileEngine.writeTable('agendamentos', agendamentos);
      closeModal();
      showToast('Agendamento salvo com sucesso!', 'success');
      await navigateTo('agenda');
    }

    function openBlockSlotModal() {
      const podologos = (CsvFileEngine.cache.usuarios || []).filter((u) => (u.perfil === 'PODOLOGIST' || u.perfil === 'ADMIN') && u.ativo === 'true');
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-extrabold text-slate-900">🔒 Bloquear Horário na Agenda</h3>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
          </div>
          <form data-pg-submit="a39" class="space-y-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Profissional</label>
              <select id="blk-prof" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                ${podologos.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Data</label>
                <input id="blk-data" type="date" value="${esc(AppState.agendaDate)}" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Início</label>
                <input id="blk-inicio" type="time" value="12:00" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Fim</label>
                <input id="blk-fim" type="time" value="13:00" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Motivo do Bloqueio</label>
              <input id="blk-motivo" type="text" required placeholder="Ex: Intervalo de almoço / Esterilização autoclave" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border text-xs font-bold">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">Salvar Bloqueio</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleCreateBlockSubmit(e) {
      e.preventDefault();
      const agendamentos = await CsvFileEngine.readTable('agendamentos');
      agendamentos.push({
        id: uid('BLK'),
        tipo: 'BLOQUEIO',
        paciente_id: '',
        profissional_id: document.getElementById('blk-prof').value,
        servico_id: '',
        unidade: 'Unidade Matriz - Jardins',
        sala: 'Bloqueio',
        data: document.getElementById('blk-data').value,
        hora_inicio: document.getElementById('blk-inicio').value,
        hora_fim: document.getElementById('blk-fim').value,
        status: 'BLOQUEIO',
        valor: '0.00',
        motivo_cancelamento: '',
        observacoes: document.getElementById('blk-motivo').value.trim(),
        criado_em: new Date().toISOString()
      });
      await CsvFileEngine.writeTable('agendamentos', agendamentos);
      closeModal();
      showToast('Bloqueio gravado com sucesso!', 'success');
      await navigateTo('agenda');
    }

    async function openAppointmentDetailModal(agId) {
      await CsvFileEngine.readTables(['agendamentos', 'pacientes', 'servicos', 'usuarios']);
      const ag = (CsvFileEngine.cache.agendamentos || []).find((a) => a.id === agId);
      if (!ag) return;

      const pac = (CsvFileEngine.cache.pacientes || []).find((p) => p.id === ag.paciente_id);
      const prof = (CsvFileEngine.cache.usuarios || []).find((u) => u.id === ag.profissional_id);
      const srv = (CsvFileEngine.cache.servicos || []).find((s) => s.id === ag.servico_id);
      const st = STATUS_CONFIG[ag.status] || STATUS_CONFIG.AGENDADA;

      const waText = pac
        ? encodeURIComponent([
            `Olá, ${String(pac.nome || '').trim().split(/\s+/)[0] || 'paciente'}! Tudo bem? 😊`,
            `Gostaríamos de confirmar sua consulta de podologia agendada${ag.data === addDaysISO(getTodayISO(), 1) ? ' para amanhã' : ''}.`,
            `📅 Data: ${formatDateBR(ag.data)}`,
            `⏰ Horário: ${String(ag.hora_inicio).slice(0, 5).replace(':', 'h')}`,
            `👨‍⚕️ Profissional: ${prof ? prof.nome : 'Nossa equipe'}`,
            'Por gentileza, responda:',
            '*1 — Confirmar consulta*',
            '*2 — Solicitar reagendamento*',
            'Agradecemos pela preferência!'
          ].join('\n'))
        : '';
      const waPhone = pac ? pac.telefone.replace(/\D/g, '') : '';

      openModal(`
        <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-slate-100">
            <div>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.badge}">${st.label}</span>
              <h3 class="text-lg font-extrabold text-slate-900 mt-1.5">
                ${ag.tipo === 'BLOQUEIO' ? '🔒 Horário Bloqueado' : esc(pac ? pac.nome : 'Atendimento')}
              </h3>
              <p class="text-xs text-slate-500">${formatDateBR(ag.data)} • ${esc(ag.hora_inicio)} às ${esc(ag.hora_fim)} • ${esc(ag.sala)}</p>
            </div>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
          </div>

          <div class="space-y-3 text-xs">
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div><strong>Profissional:</strong> ${esc(prof ? prof.nome : '—')}</div>
              ${ag.tipo !== 'BLOQUEIO' ? `
                <div><strong>Serviço:</strong> ${esc(srv ? srv.nome : '—')} (${formatCurrencyBRL(ag.valor)})</div>
                <div><strong>Telefone:</strong> ${esc(pac ? pac.telefone : '—')}</div>
              ` : ''}
              <div><strong>Observações:</strong> ${esc(ag.observacoes || 'Nenhuma')}</div>
              ${ag.motivo_cancelamento ? `<div class="text-rose-700"><strong>Motivo Cancelamento:</strong> ${esc(ag.motivo_cancelamento)}</div>` : ''}
            </div>

            ${ag.tipo !== 'BLOQUEIO' ? `
              <div>
                <p class="font-bold text-slate-700 mb-2">Atualizar Status:</p>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button data-pg-click="a40" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold">✓ Confirmar</button>
                  <button data-pg-click="a41" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold">🩺 Iniciar Sessão</button>
                  <button data-pg-click="a42" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold">🏁 Concluir</button>
                  <button data-pg-click="a43" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 font-bold">⚠ Não Compareceu</button>
                  <button data-pg-click="a44" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold">✕ Cancelar</button>
                  <button ${canClinical()?'':'hidden'} data-pg-click="a45" data-pg-click-args="${esc(JSON.stringify([String(ag.paciente_id),String(ag.id)]))}" class="py-2 px-2.5 rounded-xl bg-petrol text-white font-bold">📋 Abrir Prontuário</button>
                </div>
              </div>

              ${waPhone ? `
                <div class="pt-2">
                  <a href="https://wa.me/55${waPhone}?text=${waText}" target="_blank" rel="noopener noreferrer" class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2">
                    <span>💬 Enviar Lembrete via WhatsApp Web (wa.me)</span>
                  </a>
                </div>
              ` : ''}
            ` : `
              <button data-pg-click="a46" data-pg-click-args="${esc(JSON.stringify([String(ag.id)]))}" class="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold">
                Remover Bloqueio
              </button>
            `}
          </div>
        </div>
      `);
    }

    async function updateAppointmentStatus(agId, newStatus) {
      const agendamentos = await CsvFileEngine.readTable('agendamentos');
      const idx = agendamentos.findIndex((a) => a.id === agId);
      if (idx === -1) return;
      agendamentos[idx].status = newStatus;
      await CsvFileEngine.writeTable('agendamentos', agendamentos);

      closeModal();
      showToast(`Status alterado para ${STATUS_CONFIG[newStatus]?.label || newStatus}!`, 'success');
      await navigateTo(AppState.activeTab);
    }

    function cancelAppointmentWithReason(agId) {
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900 mb-2">Cancelar Agendamento</h3>
          <form data-pg-submit="a47" data-pg-submit-args="${esc(JSON.stringify([String(agId)]))}" class="space-y-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Motivo do Cancelamento *</label>
              <input id="cancel-reason" type="text" required placeholder="Ex: Solicitado pelo paciente com antecedência" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border text-xs font-bold">Voltar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">Confirmar Cancelamento</button>
            </div>
          </form>
        </div>
      `);
    }

    async function submitCancelAppointment(e, agId) {
      e.preventDefault();
      const reason = document.getElementById('cancel-reason').value.trim();
      const agendamentos = await CsvFileEngine.readTable('agendamentos');
      const idx = agendamentos.findIndex((a) => a.id === agId);
      if (idx >= 0) {
        agendamentos[idx].status = 'CANCELADA';
        agendamentos[idx].motivo_cancelamento = reason;
        await CsvFileEngine.writeTable('agendamentos', agendamentos);
      }
      closeModal();
      showToast('Cancelamento registrado.', 'info');
      await navigateTo(AppState.activeTab);
    }

    async function deleteAppointmentRecord(agId) {
      const agendamentos = await CsvFileEngine.readTable('agendamentos');
      const filtered = agendamentos.filter((a) => a.id !== agId);
      await CsvFileEngine.writeTable('agendamentos', filtered);
      closeModal();
      showToast('Registro removido.', 'info');
      await navigateTo(AppState.activeTab);
    }

    // ----------------------------------------------------------------------------
    // 14. MÓDULO DE PACIENTES & PERFIL 360°
    // ----------------------------------------------------------------------------
    function renderPatientsView() {
      const pacientes = CsvFileEngine.cache.pacientes || [];
      const q = AppState.patientSearch.toLowerCase().trim();
      const filtered = pacientes.filter((p) =>
        !q || p.nome.toLowerCase().includes(q) || p.cpf.includes(q) || p.telefone.includes(q)
      );

      if (AppState.selectedPatientId) {
        const pac = pacientes.find((p) => p.id === AppState.selectedPatientId);
        if (pac) return renderPatient360Profile(pac);
      }

      return `
        <div class="space-y-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div class="flex-1 min-w-[240px]">
              <input
                type="text"
                value="${esc(AppState.patientSearch)}"
                data-pg-input="a48"
                placeholder="Buscar em pacientes por nome, CPF ou telefone..."
                class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <button data-pg-click="a49" class="px-4 py-2.5 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold shadow-xs">
              + Cadastrar Paciente
            </button>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
            <table class="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr class="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th class="p-3.5">Paciente</th>
                  <th class="p-3.5">CPF / Nascimento</th>
                  <th class="p-3.5">Contato</th>
                  <th class="p-3.5">Alertas Clínicos</th>
                  <th class="p-3.5">Status</th>
                  <th class="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filtered.map((p) => `
                  <tr class="hover:bg-slate-50">
                    <td class="p-3.5">
                      <div class="font-bold text-slate-900">${esc(p.nome)}</div>
                      <div class="text-[11px] text-slate-500">${esc(p.email || 'Sem e-mail')}</div>
                    </td>
                    <td class="p-3.5 tabular-nums text-slate-600">
                      <div>${esc(p.cpf || '—')}</div>
                      <div class="text-[11px] text-slate-400">${formatDateBR(p.data_nascimento)}</div>
                    </td>
                    <td class="p-3.5 text-slate-700">${esc(p.telefone)}</td>
                    <td class="p-3.5">
                      <div class="flex flex-wrap gap-1">
                        ${p.diabetico === 'true' ? '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">Diabético</span>' : ''}
                        ${p.hipertenso === 'true' ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">Hipertenso</span>' : ''}
                        ${p.anticoagulante === 'true' ? '<span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">Anticoagulante</span>' : ''}
                        ${!canClinical()?'<span class="text-xs text-slate-400">Restrito</span>':p.diabetico !== 'true' && p.hipertenso !== 'true' && p.anticoagulante !== 'true' ? '<span class="text-xs text-slate-400">Sem alertas</span>' : ''}
                      </div>
                    </td>
                    <td class="p-3.5">
                      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${p.status === 'ATIVO' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}">
                        ${esc(p.status)}
                      </span>
                    </td>
                    <td class="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button data-pg-click="a50" data-pg-click-args="${esc(JSON.stringify([String(p.id)]))}" class="px-3 py-1.5 rounded-lg bg-petrol text-white text-xs font-bold">Perfil 360°</button>
                      <button data-pg-click="a51" data-pg-click-args="${esc(JSON.stringify([String(p.id)]))}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">Editar</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    async function openPatient360(pacId) {
      await CsvFileEngine.readTables(['pacientes', 'agendamentos', 'prontuarios', 'financeiro', 'servicos', 'usuarios']);
      AppState.selectedPatientId = pacId;
      AppState.patientProfileTab = 'dados';
      renderApp();
    }

    function renderPatient360Profile(pac) {
      const agendamentos = (CsvFileEngine.cache.agendamentos || []).filter((a) => a.paciente_id === pac.id);
      const prontuarios = (CsvFileEngine.cache.prontuarios || []).filter((r) => r.paciente_id === pac.id);
      const financeiro = (CsvFileEngine.cache.financeiro || []).filter((f) => f.paciente_id === pac.id);
      const totalGasto = financeiro.filter((f) => f.status === 'PAGO').reduce((s, f) => s + (parseFloat(f.valor) || 0), 0);

      return `
        <div class="space-y-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div class="flex items-center gap-3">
                <button data-pg-click="a52" class="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold">← Voltar</button>
                <div>
                  <h2 class="text-lg font-extrabold text-slate-900">${esc(pac.nome)}</h2>
                  <p class="text-xs text-slate-500">CPF: ${esc(pac.cpf || '—')} • Tel: ${esc(pac.telefone)} • LGPD: ${pac.consentimento_lgpd === 'true' ? 'Consentido ✓' : 'Pendente'}</p>
                </div>
              </div>
              <div class="flex gap-2">
                <button ${canClinical()?'':'hidden'} data-pg-click="a53" data-pg-click-args="${esc(JSON.stringify([String(pac.id)]))}" class="px-3.5 py-2 rounded-xl bg-mint text-white text-xs font-bold">+ Nova Evolução PEP</button>
                <button data-pg-click="a54" data-pg-click-args="${esc(JSON.stringify([String(pac.id)]))}" class="px-3.5 py-2 rounded-xl bg-petrol text-white text-xs font-bold">Editar Cadastro</button>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              <div class="p-3 rounded-xl bg-slate-50">
                <div class="text-[11px] text-slate-500 font-semibold">Consultas</div>
                <div class="text-xl font-extrabold text-slate-900">${agendamentos.length}</div>
              </div>
              <div class="p-3 rounded-xl bg-slate-50">
                <div class="text-[11px] text-slate-500 font-semibold">Evoluções PEP</div>
                <div class="text-xl font-extrabold text-petrol">${canRead('prontuarios')?prontuarios.length:'Restrito'}</div>
              </div>
              <div class="p-3 rounded-xl bg-slate-50">
                <div class="text-[11px] text-slate-500 font-semibold">Total Investido</div>
                <div class="text-xl font-extrabold text-emerald-700">${canRead('financeiro')?formatCurrencyBRL(totalGasto):'Restrito'}</div>
              </div>
              <div class="p-3 rounded-xl bg-slate-50">
                <div class="text-[11px] text-slate-500 font-semibold">Risco Clínico</div>
                <div class="text-sm font-extrabold ${pac.diabetico === 'true' ? 'text-rose-700' : 'text-slate-700'}">
                  ${!canClinical()?'Restrito':pac.diabetico === 'true' ? 'Pé Diabético' : 'Padrão'}
                </div>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div class="flex gap-2 border-b border-slate-100 pb-3 mb-4 overflow-x-auto">
              <button data-pg-click="a55" class="px-3.5 py-1.5 rounded-xl text-xs font-bold ${AppState.patientProfileTab === 'dados' ? 'bg-petrol text-white' : 'bg-slate-100 text-slate-700'}">Dados & Anamnese</button>
              <button ${canClinical()?'':'hidden'} data-pg-click="a56" class="px-3.5 py-1.5 rounded-xl text-xs font-bold ${AppState.patientProfileTab === 'pep' ? 'bg-petrol text-white' : 'bg-slate-100 text-slate-700'}">Prontuário (${prontuarios.length})</button>
              <button data-pg-click="a57" class="px-3.5 py-1.5 rounded-xl text-xs font-bold ${AppState.patientProfileTab === 'agenda' ? 'bg-petrol text-white' : 'bg-slate-100 text-slate-700'}">Consultas (${agendamentos.length})</button>
              <button ${canRead('financeiro')?'':'hidden'} data-pg-click="a58" class="px-3.5 py-1.5 rounded-xl text-xs font-bold ${AppState.patientProfileTab === 'fin' ? 'bg-petrol text-white' : 'bg-slate-100 text-slate-700'}">Financeiro (${financeiro.length})</button>
            </div>

            ${AppState.patientProfileTab === 'dados' ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div class="p-3.5 rounded-xl bg-slate-50 space-y-1.5">
                  <div><strong>Endereço:</strong> ${esc(pac.endereco || '—')}</div>
                  <div><strong>Data Nascimento:</strong> ${formatDateBR(pac.data_nascimento)}</div>
                  <div><strong>Alergias:</strong> <span class="text-rose-700 font-semibold">${canClinical()?esc(pac.alergias || 'Nenhuma'):'Restrito'}</span></div>
                  <div><strong>Medicamentos:</strong> ${canClinical()?esc(pac.medicamentos || 'Nenhum'):'Restrito'}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-slate-50 space-y-1.5">
                  <div><strong>Diabetes:</strong> ${!canClinical()?'Restrito':pac.diabetico === 'true' ? 'Sim' : 'Não'} • <strong>Hipertensão:</strong> ${!canClinical()?'Restrito':pac.hipertenso === 'true' ? 'Sim' : 'Não'}</div>
                  <div><strong>Anticoagulante:</strong> ${!canClinical()?'Restrito':pac.anticoagulante === 'true' ? 'Sim' : 'Não'}</div>
                  <div><strong>Observações Clínicas:</strong> ${canClinical()?esc(pac.observacoes_clinicas || '—'):'Restrito'}</div>
                </div>
              </div>
            ` : AppState.patientProfileTab === 'pep' ? `
              <div class="space-y-3">
                ${prontuarios.length === 0 ? '<p class="text-xs text-slate-500">Nenhuma evolução registrada.</p>' : prontuarios.map((r) => `
                  <div class="p-4 rounded-xl border border-slate-200 text-xs space-y-1.5">
                    <div class="flex justify-between font-bold text-petrol">
                      <span>Atendimento em ${formatDateBR(r.data)}</span>
                      <button data-pg-click="a59" data-pg-click-args="${esc(JSON.stringify([String(r.id)]))}" class="underline">🖨️ Imprimir Prontuário</button>
                    </div>
                    <div><strong>Queixa:</strong> ${esc(r.queixa_principal)}</div>
                    <div><strong>Procedimentos:</strong> ${esc(r.procedimentos_realizados)}</div>
                    <div><strong>Orientações:</strong> ${esc(r.orientacoes_paciente)}</div>
                  </div>
                `).join('')}
              </div>
            ` : AppState.patientProfileTab === 'agenda' ? `
              <div class="space-y-2 text-xs">
                ${agendamentos.map((a) => `
                  <div class="p-3 rounded-xl border border-slate-200 flex justify-between">
                    <span><strong>${formatDateBR(a.data)}</strong> às ${esc(a.hora_inicio)} — ${esc(a.sala)}</span>
                    <span class="font-bold">${esc(a.status)}</span>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="space-y-2 text-xs">
                ${financeiro.map((f) => `
                  <div class="p-3 rounded-xl border border-slate-200 flex justify-between">
                    <span>${formatDateBR(f.data_vencimento)} — ${esc(f.descricao)}</span>
                    <span class="font-bold ${f.status === 'PAGO' ? 'text-emerald-700' : 'text-amber-700'}">${formatCurrencyBRL(f.valor)} (${esc(f.status)})</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      `;
    }

    async function openPatientFormModal(pacId = null) {
      await CsvFileEngine.readTable('pacientes');
      const pac = pacId ? (CsvFileEngine.cache.pacientes || []).find((p) => p.id === pacId) : null;

      openModal(`
        <div class="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 my-auto">
          <div class="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">${pac ? 'Editar Paciente' : 'Novo Paciente'}</h3>
              <p class="text-xs text-slate-500">Tabela: <code class="text-petrol font-semibold">pacientes</code></p>
            </div>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
          </div>

          <form data-pg-submit="a60" data-pg-submit-args="${esc(JSON.stringify([String(pac ? pac.id : '')]))}" class="space-y-3 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Nome Completo *</label>
                <input id="pac-nome" type="text" required value="${esc(pac?.nome || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">CPF</label>
                <input id="pac-cpf" type="text" value="${esc(pac?.cpf || '')}" placeholder="000.000.000-00" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Telefone / WhatsApp *</label>
                <input id="pac-tel" type="text" required value="${esc(pac?.telefone || '')}" placeholder="(11) 99999-9999" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Data de Nascimento</label>
                <input id="pac-nasc" type="date" value="${esc(pac?.data_nascimento || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">E-mail</label>
                <input id="pac-email" type="email" value="${esc(pac?.email || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Endereço</label>
              <input id="pac-end" type="text" value="${esc(pac?.endereco || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div class="${canClinical()?'space-y-3':'hidden'}">
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap gap-4">
              <label class="inline-flex items-center gap-1.5 font-bold text-rose-800">
                <input id="pac-diab" type="checkbox" ${pac?.diabetico === 'true' ? 'checked' : ''} /> Diabético (Pé Diabético)
              </label>
              <label class="inline-flex items-center gap-1.5 font-bold text-amber-800">
                <input id="pac-hip" type="checkbox" ${pac?.hipertenso === 'true' ? 'checked' : ''} /> Hipertenso
              </label>
              <label class="inline-flex items-center gap-1.5 font-bold text-purple-800">
                <input id="pac-anti" type="checkbox" ${pac?.anticoagulante === 'true' ? 'checked' : ''} /> Uso de Anticoagulante
              </label>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Alergias</label>
                <input id="pac-alergias" type="text" value="${esc(pac?.alergias || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Medicamentos Contínuos</label>
                <input id="pac-meds" type="text" value="${esc(pac?.medicamentos || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Observações Clínicas</label>
              <textarea id="pac-obs" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">${esc(pac?.observacoes_clinicas || '')}</textarea>
            </div>

            </div>
            <div class="flex items-center justify-between pt-2">
              <label class="inline-flex items-center gap-2 font-semibold text-slate-700">
                <input id="pac-lgpd" type="checkbox" ${pac?.consentimento_lgpd === 'true' ? 'checked' : ''} />
                <span>Termo de consentimento registrado (se confirmado)</span>
              </label>
              <select id="pac-status" class="rounded-xl border border-slate-300 px-3 py-1.5 font-bold">
                <option value="ATIVO" ${!pac || pac.status === 'ATIVO' ? 'selected' : ''}>ATIVO</option>
                <option value="INATIVO" ${pac?.status === 'INATIVO' ? 'selected' : ''}>INATIVO</option>
              </select>
            </div>

            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border font-bold">Cancelar</button>
              <button type="submit" class="px-5 py-2 rounded-xl bg-petrol text-white font-bold">💾 Salvar Paciente</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleSavePatientSubmit(e, pacId) {
      e.preventDefault();
      const pacientes = await CsvFileEngine.readTable('pacientes');
      const record = {
        id: pacId || uid('PAC'),
        nome: document.getElementById('pac-nome').value.trim(),
        cpf: document.getElementById('pac-cpf').value.trim(),
        data_nascimento: document.getElementById('pac-nasc').value,
        sexo: '',
        telefone: document.getElementById('pac-tel').value.trim(),
        email: document.getElementById('pac-email').value.trim(),
        endereco: document.getElementById('pac-end').value.trim(),
        diabetico: document.getElementById('pac-diab').checked ? 'true' : 'false',
        hipertenso: document.getElementById('pac-hip').checked ? 'true' : 'false',
        anticoagulante: document.getElementById('pac-anti').checked ? 'true' : 'false',
        alergias: document.getElementById('pac-alergias').value.trim(),
        medicamentos: document.getElementById('pac-meds').value.trim(),
        observacoes_clinicas: document.getElementById('pac-obs').value.trim(),
        consentimento_lgpd: document.getElementById('pac-lgpd').checked ? 'true' : 'false',
        status: document.getElementById('pac-status').value,
        criado_em: new Date().toISOString()
      };

      if (pacId) {
        const idx = pacientes.findIndex((p) => p.id === pacId);
        if (idx >= 0) pacientes[idx] = { ...pacientes[idx], ...record };
      } else {
        pacientes.push(record);
      }

      await CsvFileEngine.writeTable('pacientes', pacientes);
      closeModal();
      showToast('Paciente salvo com sucesso!', 'success');
      await navigateTo('pacientes');
    }

    // ----------------------------------------------------------------------------
    // 15. PRONTUÁRIO ELETRÔNICO PODOLÓGICO (PEP)
    // ----------------------------------------------------------------------------
    function renderPepView() {
      const prontuarios = CsvFileEngine.cache.prontuarios || [];
      const pacientes = CsvFileEngine.cache.pacientes || [];
      const usuarios = CsvFileEngine.cache.usuarios || [];

      const filtered = prontuarios.filter((r) => AppState.pepPatientFilter === 'ALL' || r.paciente_id === AppState.pepPatientFilter);

      return `
        <div class="space-y-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div class="flex items-center gap-3 flex-wrap">
              <select data-pg-change="a61" class="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold">
                <option value="ALL">Todos os Pacientes (prontuarios)</option>
                ${pacientes.map((p) => `<option value="${esc(p.id)}" ${AppState.pepPatientFilter === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
              </select>
            </div>
            <button ${canClinical()?'':'hidden'} data-pg-click="a62" class="px-4 py-2.5 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold shadow-xs">
              + Nova Evolução Podológica (PEP)
            </button>
          </div>

          <div class="space-y-3">
            ${filtered.length === 0 ? `
              <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Nenhum registro encontrado em prontuarios.
              </div>
            ` : filtered.map((pep) => {
              const pac = pacientes.find((p) => p.id === pep.paciente_id);
              const prof = usuarios.find((u) => u.id === pep.profissional_id);
              return `
                <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="text-base font-extrabold text-slate-900">${esc(pac ? pac.nome : 'Paciente')}</span>
                        ${pac && pac.diabetico === 'true' ? '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">Pé Diabético</span>' : ''}
                      </div>
                      <p class="text-xs text-slate-500">Data: <strong>${formatDateBR(pep.data)}</strong> • Profissional: <strong>${esc(prof ? prof.nome : '—')}</strong> (${esc(prof ? prof.registro_profissional : '')})</p>
                    </div>
                    <button data-pg-click="a63" data-pg-click-args="${esc(JSON.stringify([String(pep.id)]))}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700">
                      🖨️ Imprimir / PDF
                    </button>
                  </div>

                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div class="p-3 rounded-xl bg-slate-50">
                      <div class="font-bold text-petrol mb-1">Queixa Principal & Avaliação Plantar</div>
                      <p><strong>Queixa:</strong> ${esc(pep.queixa_principal)}</p>
                      <p class="mt-1"><strong>Pé Direito:</strong> ${esc(pep.avaliacao_pe_direito || '—')}</p>
                      <p class="mt-1"><strong>Pé Esquerdo:</strong> ${esc(pep.avaliacao_pe_esquerdo || '—')}</p>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-50">
                      <div class="font-bold text-petrol mb-1">Conduta, Insumos & Orientações</div>
                      <p><strong>Procedimentos:</strong> ${esc(pep.procedimentos_realizados)}</p>
                      <p class="mt-1"><strong>Insumos:</strong> ${esc(pep.insumos_utilizados || '—')}</p>
                      <p class="mt-1"><strong>Orientações:</strong> ${esc(pep.orientacoes_paciente || '—')}</p>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    async function openPepModal(prefillPacId = '', agId = '') {
      if(!canClinical())return showToast('Seu perfil não possui acesso ao prontuário.','warning');
      await CsvFileEngine.readTables(['pacientes', 'estoque']);
      const pacientes = (CsvFileEngine.cache.pacientes || []).filter((p) => p.status === 'ATIVO');
      const estoque = CsvFileEngine.cache.estoque || [];

      openModal(`
        <div class="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 my-auto">
          <div class="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">Registro de Prontuário Podológico (PEP)</h3>
              <p class="text-xs text-slate-500">Tabela: <code class="text-petrol font-semibold">prontuarios</code></p>
            </div>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
          </div>

          <form data-pg-submit="a64" data-pg-submit-args="${esc(JSON.stringify([String(agId)]))}" class="space-y-3 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Paciente *</label>
                <select id="pep-pac" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Selecione...</option>
                  ${pacientes.map((p) => `<option value="${esc(p.id)}" ${p.id === prefillPacId ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Data do Atendimento *</label>
                <input id="pep-data" type="date" required value="${esc(getTodayISO())}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Queixa Principal *</label>
              <input id="pep-queixa" type="text" required placeholder="Ex: Dor em prega ungueal lateral do hálux direito" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Avaliação Pé Direito</label>
                <textarea id="pep-pd" rows="2" placeholder="Lâminas, pregas, região plantar..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Avaliação Pé Esquerdo</label>
                <textarea id="pep-pe" rows="2" placeholder="Lâminas, pregas, região plantar..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Procedimentos Realizados *</label>
              <textarea id="pep-proc" rows="2" required placeholder="Assepsia, espiculaectomia, desbaste, curativo oclusivo..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Insumos Utilizados</label>
                <input id="pep-insumos" type="text" placeholder="Ex: Lâmina nº 15, Clorexidina 2%" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Baixar 1 un. do Estoque (opcional)</label>
                <select id="pep-baixa-estoque" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Não baixar estoque agora</option>
                  ${estoque.map((item) => `<option value="${esc(item.id)}">${esc(item.nome)} (Saldo: ${esc(item.quantidade_atual)})</option>`).join('')}
                </select>
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Orientações ao Paciente & Evolução</label>
              <textarea id="pep-orient" rows="2" placeholder="Cuidados domiciliares e prazo de retorno..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
            </div>

            <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border font-bold">Cancelar</button>
              <button type="submit" class="px-5 py-2 rounded-xl bg-petrol text-white font-bold">💾 Salvar Evolução</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleCreatePepSubmit(e, agId) {
      e.preventDefault();
      const prontuarios = await CsvFileEngine.readTable('prontuarios');
      const baixaId = document.getElementById('pep-baixa-estoque').value;

      if (baixaId) {
        const estoque = await CsvFileEngine.readTable('estoque');
        const idx = estoque.findIndex((item) => item.id === baixaId);
        if (idx >= 0) {
          const atual = Math.max(0, (parseFloat(estoque[idx].quantidade_atual) || 0) - 1);
          estoque[idx].quantidade_atual = String(atual);
          estoque[idx].atualizado_em = new Date().toISOString();
          await CsvFileEngine.writeTable('estoque', estoque);
        }
      }

      prontuarios.unshift({
        id: uid('PEP'),
        agendamento_id: agId || '',
        paciente_id: document.getElementById('pep-pac').value,
        profissional_id: AppState.currentUser.id,
        data: document.getElementById('pep-data').value,
        queixa_principal: document.getElementById('pep-queixa').value.trim(),
        avaliacao_pe_direito: document.getElementById('pep-pd').value.trim(),
        avaliacao_pe_esquerdo: document.getElementById('pep-pe').value.trim(),
        procedimentos_realizados: document.getElementById('pep-proc').value.trim(),
        insumos_utilizados: document.getElementById('pep-insumos').value.trim(),
        orientacoes_paciente: document.getElementById('pep-orient').value.trim(),
        evolucao_clinica: document.getElementById('pep-orient').value.trim(),
        criado_em: new Date().toISOString()
      });

      await CsvFileEngine.writeTable('prontuarios', prontuarios);
      closeModal();
      showToast('Evolução clínica salva com sucesso!', 'success');
      await navigateTo('prontuario');
    }

    function printPepRecord(pepId) {
      const pep = (CsvFileEngine.cache.prontuarios || []).find((p) => p.id === pepId);
      if (!pep) return;
      const pac = (CsvFileEngine.cache.pacientes || []).find((p) => p.id === pep.paciente_id);
      const prof = (CsvFileEngine.cache.usuarios || []).find((u) => u.id === pep.profissional_id);

      openModal(`
        <div id="print-area" class="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl border border-slate-200">
          <div class="flex justify-between items-start border-b pb-4 mb-4">
            <div>
              <h2 class="text-xl font-extrabold text-petrol">PodoGestor Pro • Prontuário Podológico</h2>
              <p class="text-xs text-slate-500">Documento Clínico Emitido em ${formatDateBR(getTodayISO())}</p>
            </div>
            <div class="no-print flex gap-2">
              <button data-pg-click="a65" class="px-3 py-1.5 rounded-lg bg-petrol text-white text-xs font-bold">Imprimir</button>
              <button data-pg-click="a12" class="px-3 py-1.5 rounded-lg border text-xs font-bold">Fechar</button>
            </div>
          </div>
          <div class="space-y-3 text-xs leading-relaxed">
            <p><strong>Paciente:</strong> ${esc(pac ? pac.nome : '—')} • <strong>CPF:</strong> ${esc(pac ? pac.cpf : '—')}</p>
            <p><strong>Data Atendimento:</strong> ${formatDateBR(pep.data)} • <strong>Profissional:</strong> ${esc(prof ? prof.nome : '—')} (${esc(prof ? prof.registro_profissional : '')})</p>
            <hr />
            <p><strong>Queixa Principal:</strong> ${esc(pep.queixa_principal)}</p>
            <p><strong>Avaliação Pé Direito:</strong> ${esc(pep.avaliacao_pe_direito)}</p>
            <p><strong>Avaliação Pé Esquerdo:</strong> ${esc(pep.avaliacao_pe_esquerdo)}</p>
            <p><strong>Procedimentos Realizados:</strong> ${esc(pep.procedimentos_realizados)}</p>
            <p><strong>Orientações ao Paciente:</strong> ${esc(pep.orientacoes_paciente)}</p>
          </div>
        </div>
      `);
    }

    // ----------------------------------------------------------------------------
    // 16. MÓDULO FINANCEIRO & FLUXO DE CAIXA
    // ----------------------------------------------------------------------------
    function renderFinancialView() {
      const financeiro = CsvFileEngine.cache.financeiro || [];
      const filtered = financeiro.filter((f) => {
        if (AppState.finTypeFilter !== 'ALL' && f.tipo !== AppState.finTypeFilter) return false;
        if (AppState.finStatusFilter !== 'ALL' && f.status !== AppState.finStatusFilter) return false;
        return true;
      });

      const receitasPagas = financeiro.filter((f) => f.tipo === 'RECEITA' && f.status === 'PAGO').reduce((s, f) => s + (parseFloat(f.valor) || 0), 0);
      const receitasPendentes = financeiro.filter((f) => f.tipo === 'RECEITA' && f.status === 'PENDENTE').reduce((s, f) => s + (parseFloat(f.valor) || 0), 0);
      const despesasPagas = financeiro.filter((f) => f.tipo === 'DESPESA' && f.status === 'PAGO').reduce((s, f) => s + (parseFloat(f.valor) || 0), 0);
      const saldo = receitasPagas - despesasPagas;

      return `
        <div class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl p-4 border border-slate-200">
              <div class="text-xs text-slate-500 font-semibold">Receitas Recebidas</div>
              <div class="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">${formatCurrencyBRL(receitasPagas)}</div>
            </div>
            <div class="bg-white rounded-2xl p-4 border border-slate-200">
              <div class="text-xs text-slate-500 font-semibold">Contas a Receber</div>
              <div class="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">${formatCurrencyBRL(receitasPendentes)}</div>
            </div>
            <div class="bg-white rounded-2xl p-4 border border-slate-200">
              <div class="text-xs text-slate-500 font-semibold">Despesas Pagas</div>
              <div class="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">${formatCurrencyBRL(despesasPagas)}</div>
            </div>
            <div class="bg-white rounded-2xl p-4 border border-slate-200">
              <div class="text-xs text-slate-500 font-semibold">Saldo Líquido em Caixa</div>
              <div class="text-2xl font-extrabold ${saldo >= 0 ? 'text-petrol' : 'text-rose-700'} mt-1 tabular-nums">${formatCurrencyBRL(saldo)}</div>
            </div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div class="flex gap-2 flex-wrap">
              <select data-pg-change="a66" class="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold">
                <option value="ALL">Todas as Movimentações</option>
                <option value="RECEITA" ${AppState.finTypeFilter === 'RECEITA' ? 'selected' : ''}>Somente Receitas</option>
                <option value="DESPESA" ${AppState.finTypeFilter === 'DESPESA' ? 'selected' : ''}>Somente Despesas</option>
              </select>
              <select data-pg-change="a67" class="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold">
                <option value="ALL">Todos os Status</option>
                <option value="PAGO" ${AppState.finStatusFilter === 'PAGO' ? 'selected' : ''}>Pago / Baixado</option>
                <option value="PENDENTE" ${AppState.finStatusFilter === 'PENDENTE' ? 'selected' : ''}>Pendente</option>
              </select>
            </div>
            <button data-pg-click="a68" class="px-4 py-2.5 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold">
              + Novo Lançamento Financeiro
            </button>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr class="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th class="p-3.5">Vencimento</th>
                  <th class="p-3.5">Descrição / Categoria</th>
                  <th class="p-3.5">Forma Pagto</th>
                  <th class="p-3.5">Valor</th>
                  <th class="p-3.5">Status</th>
                  <th class="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filtered.map((f) => `
                  <tr class="hover:bg-slate-50">
                    <td class="p-3.5 tabular-nums">${formatDateBR(f.data_vencimento)}</td>
                    <td class="p-3.5">
                      <div class="font-bold text-slate-900">${esc(f.descricao)}</div>
                      <div class="text-[11px] text-slate-500">${esc(f.tipo)} • ${esc(f.categoria)}</div>
                    </td>
                    <td class="p-3.5 text-slate-600">${esc(f.forma_pagamento)}</td>
                    <td class="p-3.5 font-extrabold tabular-nums ${f.tipo === 'RECEITA' ? 'text-emerald-700' : 'text-rose-700'}">
                      ${f.tipo === 'RECEITA' ? '+' : '-'} ${formatCurrencyBRL(f.valor)}
                    </td>
                    <td class="p-3.5">
                      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${f.status === 'PAGO' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                        ${esc(f.status)}
                      </span>
                    </td>
                    <td class="p-3.5 text-right">
                      ${f.status === 'PENDENTE' ? `
                        <button data-pg-click="a69" data-pg-click-args="${esc(JSON.stringify([String(f.id)]))}" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                          Confirmar Baixa
                        </button>
                      ` : `<span class="text-xs text-slate-400">Pago em ${formatDateBR(f.data_pagamento)}</span>`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    function openFinancialModal() {
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-extrabold text-slate-900">Novo Lançamento (financeiro)</h3>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold">✕</button>
          </div>
          <form data-pg-submit="a70" class="space-y-3 text-xs">
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block font-bold mb-1">Tipo</label>
                <select id="fin-tipo" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="RECEITA">Receita (+)</option>
                  <option value="DESPESA">Despesa (-)</option>
                </select>
              </div>
              <div>
                <label class="block font-bold mb-1">Forma Pagamento</label>
                <select id="fin-forma" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="PIX">PIX</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro</option>
                  <option value="TRANSFERENCIA">Transferência</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-bold mb-1">Descrição *</label>
              <input id="fin-desc" type="text" required placeholder="Ex: Atendimento Podológico / Compra de Insumos" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block font-bold mb-1">Valor (R$) *</label>
                <input id="fin-valor" type="number" step="0.01" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold" />
              </div>
              <div>
                <label class="block font-bold mb-1">Status</label>
                <select id="fin-status" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="PAGO">Pago</option>
                  <option value="PENDENTE">Pendente</option>
                </select>
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border font-bold">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-petrol text-white font-bold">💾 Salvar</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleCreateFinancialSubmit(e) {
      e.preventDefault();
      const financeiro = await CsvFileEngine.readTable('financeiro');
      const status = document.getElementById('fin-status').value;
      const today = getTodayISO();
      financeiro.unshift({
        id: uid('FIN'),
        tipo: document.getElementById('fin-tipo').value,
        categoria: 'Movimentação Clínica',
        descricao: document.getElementById('fin-desc').value.trim(),
        paciente_id: '',
        agendamento_id: '',
        data_vencimento: today,
        data_pagamento: status === 'PAGO' ? today : '',
        forma_pagamento: document.getElementById('fin-forma').value,
        valor: parseFloat(document.getElementById('fin-valor').value || '0').toFixed(2),
        status,
        criado_em: new Date().toISOString()
      });
      await CsvFileEngine.writeTable('financeiro', financeiro);
      closeModal();
      showToast('Lançamento salvo com sucesso!', 'success');
      await navigateTo('financeiro');
    }

    async function settleFinancialRecord(finId) {
      const financeiro = await CsvFileEngine.readTable('financeiro');
      const idx = financeiro.findIndex((f) => f.id === finId);
      if (idx >= 0) {
        financeiro[idx].status = 'PAGO';
        financeiro[idx].data_pagamento = getTodayISO();
        await CsvFileEngine.writeTable('financeiro', financeiro);
        showToast('Baixa financeira confirmada!', 'success');
        await navigateTo('financeiro');
      }
    }

    // ----------------------------------------------------------------------------
    // 17. CONTROLE DE ESTOQUE E MATERIAIS (COM EDIÇÃO COMPLETA E EXCLUSÃO)
    // ----------------------------------------------------------------------------
    function renderInventoryView() {
      const estoque = CsvFileEngine.cache.estoque || [];
      const q = AppState.stockSearch.toLowerCase().trim();
      const fornecedores = [...new Set(estoque.map(item => (item.fornecedor || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      if (!fornecedores.includes(AppState.stockSupplier)) AppState.stockSupplier = '';
      const filtered = estoque.filter((item) =>
        (!AppState.stockSupplier || (item.fornecedor || '').trim() === AppState.stockSupplier) && (
        !q ||
        item.nome.toLowerCase().includes(q) ||
        item.codigo.toLowerCase().includes(q) ||
        (item.categoria || '').toLowerCase().includes(q) ||
        (item.lote || '').toLowerCase().includes(q)
        )
      );

      return `
        <div class="space-y-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value="${esc(AppState.stockSearch)}"
              data-pg-input="a71"
              placeholder="Buscar insumo por código, nome, categoria ou lote em estoque..."
              class="flex-1 min-w-[220px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <select aria-label="Filtrar por fornecedor" title="Filtrar por fornecedor" data-pg-change="a72" class="min-w-[180px] max-w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm">
              <option value="">Todos os fornecedores</option>
              ${fornecedores.map(fornecedor => `<option value="${esc(fornecedor)}" ${AppState.stockSupplier === fornecedor ? 'selected' : ''}>${esc(fornecedor)}</option>`).join('')}
            </select>
            <button data-pg-click="a73" class="px-4 py-2.5 rounded-xl bg-petrol hover:bg-petrol-light text-white text-xs font-bold">
              + Novo Insumo
            </button>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr class="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th class="p-3.5">Código / Produto</th>
                  <th class="p-3.5">Lote / Validade</th>
                  <th class="p-3.5">Saldo Atual</th>
                  <th class="p-3.5">Mínimo</th>
                  <th class="p-3.5 text-right">Movimentar Estoque & Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${filtered.length === 0 ? `
                  <tr><td colspan="5" class="p-8 text-center text-slate-500">Nenhum insumo encontrado em estoque.</td></tr>
                ` : filtered.map((item) => {
                  const isLow = (parseFloat(item.quantidade_atual) || 0) <= (parseFloat(item.estoque_minimo) || 0);
                  return `
                    <tr class="hover:bg-slate-50">
                      <td class="p-3.5">
                        <div class="font-bold text-slate-900">${esc(item.nome)}</div>
                        <div class="text-[11px] text-slate-500">
                          ${esc(item.codigo)} • ${esc(item.categoria || 'Insumos Clínicos')}
                          ${item.fornecedor ? ` • Forn.: ${esc(item.fornecedor)}` : ''}
                          ${parseFloat(item.custo_unitario) > 0 ? ` • Custo: ${formatCurrencyBRL(item.custo_unitario)}` : ''}
                        </div>
                      </td>
                      <td class="p-3.5 text-slate-600 tabular-nums">Lote: ${esc(item.lote || '—')} • Val.: ${formatDateBR(item.validade)}</td>
                      <td class="p-3.5">
                        <button
                          data-pg-click="a74" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}"
                          title="Clique para editar saldo ou dados do insumo"
                          class="px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums cursor-pointer hover:ring-2 hover:ring-petrol/30 transition ${isLow ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}"
                        >
                          ${esc(item.quantidade_atual)} ${esc(item.unidade_medida)}
                        </button>
                      </td>
                      <td class="p-3.5 tabular-nums text-slate-500">${esc(item.estoque_minimo)} ${esc(item.unidade_medida)}</td>
                      <td class="p-3.5 text-right space-x-1 whitespace-nowrap">
                        <button data-pg-click="a75" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs">+1 Entrada</button>
                        <button data-pg-click="a76" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold text-xs">-1 Saída</button>
                        <button data-pg-click="a74" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" title="Alterar dados e estoque do insumo" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-petrol hover:text-white text-slate-700 border border-slate-200 font-bold text-xs transition">✏️ Editar</button>
                        <button data-pg-click="a77" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" title="Excluir insumo" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-500 border border-slate-200 font-bold text-xs transition">🗑️</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    async function adjustStockQty(itemId, delta) {
      const estoque = await CsvFileEngine.readTable('estoque');
      const idx = estoque.findIndex((i) => i.id === itemId);
      if (idx === -1) return;
      const nextVal = Math.max(0, (parseFloat(estoque[idx].quantidade_atual) || 0) + delta);
      estoque[idx].quantidade_atual = String(nextVal);
      estoque[idx].atualizado_em = new Date().toISOString();
      await CsvFileEngine.writeTable('estoque', estoque);
      showToast(`Saldo de "${estoque[idx].nome}" atualizado para ${nextVal} ${estoque[idx].unidade_medida}!`, 'success');
      await navigateTo('estoque');
    }

    async function openStockItemModal(itemId = null) {
      await CsvFileEngine.readTable('estoque');
      const item = itemId ? (CsvFileEngine.cache.estoque || []).find((i) => i.id === itemId) : null;
      const isEdit = Boolean(item);

      openModal(`
        <div class="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-auto">
          <div class="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">${isEdit ? 'Alterar Insumo & Estoque' : 'Cadastrar Novo Insumo'}</h3>
              <p class="text-xs text-slate-500">Gravação automática em <code class="text-petrol font-semibold">estoque</code></p>
            </div>
            <button data-pg-click="a12" class="text-slate-400 hover:text-slate-700 font-bold text-lg">✕</button>
          </div>

          <form data-pg-submit="a78" data-pg-submit-args="${esc(JSON.stringify([String(isEdit ? item.id : '')]))}" class="space-y-3 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Código *</label>
                <input id="st-cod" required value="${esc(item?.codigo || '')}" placeholder="INS-005" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Categoria</label>
                <input id="st-cat" value="${esc(item?.categoria || 'Insumos Clínicos')}" placeholder="Descartáveis, EPI, Órteses..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Unidade Medida *</label>
                <input id="st-un" value="${esc(item?.unidade_medida || 'UN')}" required placeholder="UN, CX, FR, KT" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase" />
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Nome / Descrição do Insumo *</label>
              <input id="st-nome" required value="${esc(item?.nome || '')}" placeholder="Ex: Lâmina de Bisturi Nº 15" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label class="block font-bold text-petrol mb-1">${isEdit ? 'Saldo Atual em Estoque *' : 'Qtd. Inicial *'}</label>
                <input id="st-qtd" type="number" step="any" min="0" required value="${esc(item?.quantidade_atual ?? '10')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-extrabold bg-white" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Estoque Mínimo *</label>
                <input id="st-min" type="number" step="any" min="0" required value="${esc(item?.estoque_minimo ?? '3')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Custo Unitário (R$)</label>
                <input id="st-custo" type="number" step="0.01" min="0" value="${esc(item?.custo_unitario || '0.00')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Lote</label>
                <input id="st-lote" value="${esc(item?.lote || '')}" placeholder="Ex: LT2026A" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Validade</label>
                <input id="st-val" type="date" value="${esc(item?.validade || '')}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Fornecedor</label>
                <input id="st-forn" value="${esc(item?.fornecedor || '')}" placeholder="Nome do fornecedor" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="sm:col-span-2">
                <label for="st-forn-endereco" class="block font-bold text-slate-700 mb-1">Endereço do fornecedor</label>
                <input id="st-forn-endereco" type="text" value="${esc(item?.fornecedor_endereco || '')}" placeholder="Rua, número, bairro, cidade, CEP" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="st-forn-fixo" class="block font-bold text-slate-700 mb-1">Telefone fixo</label>
                <input id="st-forn-fixo" type="tel" value="${esc(item?.fornecedor_telefone_fixo || '')}" placeholder="(00) 0000-0000" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="st-forn-celular" class="block font-bold text-slate-700 mb-1">Celular</label>
                <input id="st-forn-celular" type="tel" value="${esc(item?.fornecedor_celular || '')}" placeholder="(00) 00000-0000" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label for="st-forn-representante" class="block font-bold text-slate-700 mb-1">Contato / representante</label>
                <input id="st-forn-representante" type="text" value="${esc(item?.fornecedor_representante || '')}" placeholder="Nome do representante" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              ${isEdit ? `
                <button type="button" data-pg-click="a79" data-pg-click-args="${esc(JSON.stringify([String(item.id)]))}" class="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold">
                  🗑️ Excluir Insumo
                </button>
              ` : '<div></div>'}
              <div class="flex gap-2">
                <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border border-slate-300 font-bold">Cancelar</button>
                <button type="submit" class="px-5 py-2 rounded-xl bg-petrol hover:bg-petrol-light text-white font-bold shadow">
                  💾 ${isEdit ? 'Salvar Alterações' : 'Cadastrar Insumo'}
                </button>
              </div>
            </div>
          </form>
        </div>
      `);
    }

    async function handleSaveStockSubmit(e, itemId) {
      e.preventDefault();
      const estoque = await CsvFileEngine.readTable('estoque');
      const nowISO = new Date().toISOString();

      const updatedFields = {
        codigo: document.getElementById('st-cod').value.trim(),
        nome: document.getElementById('st-nome').value.trim(),
        categoria: document.getElementById('st-cat').value.trim() || 'Insumos Clínicos',
        unidade_medida: document.getElementById('st-un').value.trim().toUpperCase() || 'UN',
        quantidade_atual: String(parseFloat(document.getElementById('st-qtd').value || '0')),
        estoque_minimo: String(parseFloat(document.getElementById('st-min').value || '0')),
        custo_unitario: parseFloat(document.getElementById('st-custo').value || '0').toFixed(2),
        lote: document.getElementById('st-lote').value.trim(),
        validade: document.getElementById('st-val').value,
        fornecedor: document.getElementById('st-forn').value.trim(),
        fornecedor_endereco: document.getElementById('st-forn-endereco').value.trim(),
        fornecedor_telefone_fixo: document.getElementById('st-forn-fixo').value.trim(),
        fornecedor_celular: document.getElementById('st-forn-celular').value.trim(),
        fornecedor_representante: document.getElementById('st-forn-representante').value.trim(),
        atualizado_em: nowISO
      };

      if (itemId) {
        const idx = estoque.findIndex((i) => i.id === itemId);
        if (idx >= 0) {
          estoque[idx] = { ...estoque[idx], ...updatedFields };
        }
        await CsvFileEngine.writeTable('estoque', estoque);
        closeModal();
        showToast(`Insumo "${updatedFields.nome}" atualizado em estoque!`, 'success');
      } else {
        estoque.push({
          id: uid('EST'),
          ...updatedFields
        });
        await CsvFileEngine.writeTable('estoque', estoque);
        closeModal();
        showToast(`Insumo "${updatedFields.nome}" cadastrado em estoque!`, 'success');
      }

      await navigateTo('estoque');
    }

    async function deleteStockItem(itemId, fromModal = false) {
      const estoque = await CsvFileEngine.readTable('estoque');
      const item = estoque.find((i) => i.id === itemId);
      if (!item) return;

      if (!window.confirm(`Deseja realmente excluir o insumo "${item.nome}" (${item.codigo}) de estoque?`)) {
        return;
      }

      const filtered = estoque.filter((i) => i.id !== itemId);
      await CsvFileEngine.writeTable('estoque', filtered);
      if (fromModal) closeModal();
      showToast(`Insumo "${item.nome}" removido de estoque.`, 'info');
      await navigateTo('estoque');
    }

    // ----------------------------------------------------------------------------
    // 18. PROFISSIONAIS, RELATÓRIOS & CENTRAL MySQL
    // ----------------------------------------------------------------------------
    function renderProfessionalsView() {
      const usuarios = CsvFileEngine.cache.usuarios || [];
      const agendamentos = CsvFileEngine.cache.agendamentos || [];
      const pros = usuarios.filter((u) => u.perfil === 'PODOLOGIST' || u.perfil === 'ADMIN');

      return `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${pros.map((p) => {
            const totalAtend = agendamentos.filter((a) => a.profissional_id === p.id && a.status === 'CONCLUIDA').length;
            return `
              <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2">
                <div class="flex items-center justify-between">
                  <h3 class="text-base font-extrabold text-slate-900">${esc(p.nome)}</h3>
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-mint-soft text-petrol">${esc(p.registro_profissional || 'Especialista')}</span>
                </div>
                <p class="text-xs text-slate-600"><strong>Especialidade:</strong> ${esc(p.especialidade || 'Podologia Geral')}</p>
                <p class="text-xs text-slate-600"><strong>Sala Padrão:</strong> ${esc(p.sala_padrao || 'Consultório 01')}</p>
                <div class="pt-2 border-t border-slate-100 flex justify-between text-xs">
                  <span>Atendimentos concluídos: <strong>${totalAtend}</strong></span>
                  <span class="font-bold ${p.ativo === 'true' ? 'text-emerald-700' : 'text-rose-700'}">${p.ativo === 'true' ? 'Ativo' : 'Inativo'}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    function renderReportsView() {
      const agendamentos = CsvFileEngine.cache.agendamentos || [];
      const financeiro = CsvFileEngine.cache.financeiro || [];
      const servicos = CsvFileEngine.cache.servicos || [];

      const byService = servicos.map((s) => {
        const count = agendamentos.filter((a) => a.servico_id === s.id && a.status !== 'CANCELADA').length;
        return { nome: s.nome, count };
      }).sort((a, b) => b.count - a.count);

      return `
        <div class="space-y-4">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-base font-extrabold text-slate-900">Relatórios Consolidados</h3>
              <p class="text-xs text-slate-500">Extraídos diretamente das tabelas MySQL</p>
            </div>
            <button data-pg-click="a80" class="px-4 py-2 rounded-xl bg-petrol text-white text-xs font-bold">
              ⬇ Exportar Todos os Relatórios (.CSV)
            </button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="bg-white rounded-2xl border border-slate-200 p-5">
              <h4 class="text-sm font-bold text-slate-900 mb-3">Procedimentos Mais Agendados</h4>
              <div class="space-y-2.5 text-xs">
                ${byService.map((item) => `
                  <div>
                    <div class="flex justify-between font-semibold mb-1">
                      <span>${esc(item.nome)}</span>
                      <span>${item.count} agend.</span>
                    </div>
                    <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div class="h-full bg-petrol rounded-full" style="width: ${Math.min(100, item.count * 25)}%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-5">
              <h4 class="text-sm font-bold text-slate-900 mb-3">Resumo Operacional</h4>
              <div class="space-y-2 text-xs">
                <div class="flex justify-between py-1.5 border-b"><span>Total de Agendamentos Registrados</span><strong>${agendamentos.length}</strong></div>
                <div class="flex justify-between py-1.5 border-b"><span>Lançamentos Financeiros</span><strong>${financeiro.length}</strong></div>
                <div class="flex justify-between py-1.5"><span>Diretório de Dados</span><strong class="text-emerald-700 font-mono">MySQL</strong></div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    function renderSettingsView() {
      const usuarios = CsvFileEngine.cache.usuarios || [];
      const servicos = CsvFileEngine.cache.servicos || [];
      const logs = CsvFileEngine.cache.auditoria_lgpd || [];
      const connected = CsvFileEngine.isConnected();

      return `
        <div class="space-y-4">
          <div class="flex gap-2 flex-wrap bg-white p-2 rounded-2xl border border-slate-200">
            <button data-pg-click="a81" class="px-4 py-2 rounded-xl text-xs font-bold ${AppState.configTab === 'csv_hub' ? 'bg-petrol text-white' : 'text-slate-600 hover:bg-slate-100'}">🗂️ Banco MySQL</button>
            <button data-pg-click="a82" class="px-4 py-2 rounded-xl text-xs font-bold ${AppState.configTab === 'usuarios' ? 'bg-petrol text-white' : 'text-slate-600 hover:bg-slate-100'}">👥 Usuários & Senhas (${usuarios.length})</button>
            <button data-pg-click="a83" class="px-4 py-2 rounded-xl text-xs font-bold ${AppState.configTab === 'servicos' ? 'bg-petrol text-white' : 'text-slate-600 hover:bg-slate-100'}">🩺 Serviços (${servicos.length})</button>
            ${pgThemeTrigger()}
            <button data-pg-click="a84" class="px-4 py-2 rounded-xl text-xs font-bold ${AppState.configTab === 'auditoria' ? 'bg-petrol text-white' : 'text-slate-600 hover:bg-slate-100'}">🛡️ Auditoria LGPD (${logs.length})</button>
          </div>

          ${AppState.configTab === 'csv_hub' ? `
            <div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h3 class="text-base font-extrabold text-slate-900">Tabelas MySQL e importação CSV</h3>
                  <p class="text-xs text-slate-500 mt-0.5">
                    Modo atual: ${connected
                      ? `<strong class="text-emerald-700">Conectado ao banco "${esc(CsvFileEngine.folderName)}"</strong>.`
                      : '<strong class="text-petrol">Banco indisponível</strong>. Utilize Testar conexão.'}
                  </p>
                </div>
                <div class="flex gap-2 flex-wrap">
                  <button data-pg-click="a20" class="px-4 py-2 rounded-xl bg-mint text-white text-xs font-bold">
                    📂 ${connected ? 'Testar conexão' : 'Testar conexão'}
                  </button>
                  <button data-pg-click="a80" class="px-4 py-2 rounded-xl bg-petrol text-white text-xs font-bold">
                    ⬇ Exportar tabelas permitidas
                  </button>
                  <label ${isAdmin()?'':'hidden'} class="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold cursor-pointer">
                    ⬆ Importar .CSV
                    <input type="file" accept=".csv" multiple data-pg-change="a85" class="hidden" />
                  </label>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${Object.keys(CSV_SCHEMAS).filter(canRead).map((key) => {
                  const s = CSV_SCHEMAS[key];
                  const count = (CsvFileEngine.cache[key] || []).length;
                  return `
                    <div class="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <div class="font-mono font-bold text-sm text-petrol">${s.path}</div>
                        <div class="text-xs text-slate-500">${esc(s.label)} • <strong>${count}</strong> registro(s)</div>
                      </div>
                      <button data-pg-click="a86" data-pg-click-args="${esc(JSON.stringify([String(key)]))}" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">
                        ⬇ Baixar
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : AppState.configTab === 'usuarios' ? `
            <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div class="flex justify-between items-center">
                <h3 class="text-base font-extrabold text-slate-900">Usuários Cadastrados (usuarios)</h3>
                <button ${isAdmin()?'':'hidden'} data-pg-click="a87" class="px-4 py-2 rounded-xl bg-petrol text-white text-xs font-bold">+ Novo Usuário</button>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead><tr class="bg-slate-50 border-b text-slate-500 uppercase"><th class="p-3">Nome</th><th class="p-3">E-mail</th><th class="p-3">Perfil</th><th class="p-3">Status</th><th class="p-3 text-right">Ações</th></tr></thead>
                  <tbody class="divide-y">
                    ${usuarios.map((u) => `
                      <tr>
                        <td class="p-3 font-bold">${esc(u.nome)}</td>
                        <td class="p-3">${esc(u.email)}</td>
                        <td class="p-3">${esc(ROLES[u.perfil]?.label || u.perfil)}</td>
                        <td class="p-3">${u.ativo === 'true' ? 'Ativo' : 'Inativo'}</td>
                        <td class="p-3 text-right">
                          <button ${isAdmin()?'':'hidden'} data-pg-click="a88" data-pg-click-args="${esc(JSON.stringify([String(u.id)]))}" class="px-2.5 py-1 rounded-lg border text-xs font-semibold">
                            ${u.ativo === 'true' ? 'Desativar' : 'Ativar'}
                          </button>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : AppState.configTab === 'servicos' ? `
            <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div class="flex justify-between items-center">
                <h3 class="text-base font-extrabold text-slate-900">Catálogo de Serviços (servicos)</h3>
                <button ${isAdmin()?'':'hidden'} data-pg-click="a89" class="px-4 py-2 rounded-xl bg-petrol text-white text-xs font-bold">+ Novo Serviço</button>
              </div>
              <div class="space-y-2 text-xs">
                ${servicos.map((s) => `
                  <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
                    <div><strong>${esc(s.nome)}</strong> • ${esc(s.duracao_min)} min</div>
                    <div class="font-extrabold text-petrol">${formatCurrencyBRL(s.valor)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : `
            <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 class="text-base font-extrabold text-slate-900">Trilha de Auditoria LGPD (auditoria_lgpd)</h3>
              <div class="space-y-2 max-h-[450px] overflow-y-auto text-xs">
                ${logs.map((l) => `
                  <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div class="flex justify-between font-bold text-slate-700">
                      <span>${esc(l.acao)} • ${esc(l.tabela)}</span>
                      <span class="text-slate-400 font-normal">${esc(l.data_hora)}</span>
                    </div>
                    <p class="text-slate-600 mt-0.5">${esc(l.detalhes)} (${esc(l.usuario_email)})</p>
                  </div>
                `).join('')}
              </div>
            </div>
          `}
        </div>
      `;
    }

    function openNewUserModal() {
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900 mb-3">Novo Usuário (usuarios)</h3>
          <form data-pg-submit="a90" class="space-y-3 text-xs">
            <div><label class="block font-bold mb-1">Nome Completo *</label><input id="nu-nome" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label class="block font-bold mb-1">E-mail *</label><input id="nu-email" type="email" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label class="block font-bold mb-1">Senha Inicial (mín. 12 caracteres) *</label><input id="nu-senha" type="password" minlength="12" maxlength="256" autocomplete="new-password" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
            <div>
              <label class="block font-bold mb-1">Perfil RBAC</label>
              <select id="nu-perfil" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="PODOLOGIST">Podólogo(a)</option>
                <option value="RECEPTIONIST">Recepcionista</option>
                <option value="MANAGER">Gestor</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border font-bold">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-petrol text-white font-bold">Salvar</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleCreateUserSubmit(e) {
      e.preventDefault();
      const usuarios = await CsvFileEngine.readTable('usuarios');
      usuarios.push({
        id: uid('USR'),
        nome: document.getElementById('nu-nome').value.trim(),
        email: document.getElementById('nu-email').value.trim().toLowerCase(),
        newPassword: document.getElementById('nu-senha').value,
        perfil: document.getElementById('nu-perfil').value,
        registro_profissional: '',
        especialidade: 'Podologia Clínica',
        sala_padrao: 'Consultório 01',
        cor_agenda: '#0F4C5C',
        ativo: 'true',
        criado_em: new Date().toISOString()
      });
      await CsvFileEngine.writeTable('usuarios', usuarios);
      closeModal();
      showToast('Usuário cadastrado!', 'success');
      await navigateTo('configuracoes');
    }

    async function toggleUserActive(userId) {
      const usuarios = await CsvFileEngine.readTable('usuarios');
      const idx = usuarios.findIndex((u) => u.id === userId);
      if (idx >= 0) {
        usuarios[idx].ativo = usuarios[idx].ativo === 'true' ? 'false' : 'true';
        await CsvFileEngine.writeTable('usuarios', usuarios);
        showToast('Status atualizado!', 'success');
        await navigateTo('configuracoes');
      }
    }

    function openNewServiceModal() {
      openModal(`
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <h3 class="text-base font-extrabold text-slate-900 mb-3">Novo Serviço (servicos)</h3>
          <form data-pg-submit="a91" class="space-y-3 text-xs">
            <div><label class="block font-bold mb-1">Nome do Procedimento *</label><input id="ns-nome" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block font-bold mb-1">Duração (min) *</label><input id="ns-dur" type="number" value="45" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
              <div><label class="block font-bold mb-1">Valor (R$) *</label><input id="ns-val" type="number" step="0.01" value="150.00" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" /></div>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" data-pg-click="a12" class="px-4 py-2 rounded-xl border font-bold">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl bg-petrol text-white font-bold">Salvar</button>
            </div>
          </form>
        </div>
      `);
    }

    async function handleCreateServiceSubmit(e) {
      e.preventDefault();
      const servicos = await CsvFileEngine.readTable('servicos');
      servicos.push({
        id: uid('SRV'),
        nome: document.getElementById('ns-nome').value.trim(),
        categoria: 'Podologia',
        duracao_min: document.getElementById('ns-dur').value,
        intervalo_min: '15',
        valor: parseFloat(document.getElementById('ns-val').value || '0').toFixed(2),
        ativo: 'true'
      });
      await CsvFileEngine.writeTable('servicos', servicos);
      closeModal();
      showToast('Serviço cadastrado!', 'success');
      await navigateTo('configuracoes');
    }

    // ----------------------------------------------------------------------------
    // 19. INICIALIZAÇÃO DO SISTEMA (CONSOME usuarios NA ABERTURA)
    // ----------------------------------------------------------------------------
    pgThemeLoadForUser();
    document.getElementById('pg-theme-dialog').addEventListener('cancel', (event) => {
      event.preventDefault();
      pgThemeCancel();
    });
    window.addEventListener('DOMContentLoaded', async () => {
      renderApp();
      const health=CsvFileEngine.tryAutoRestoreConnection();
      try{const user=await api('/api/me');AppState.currentUser=user;pgThemeLoadForUser();await navigateTo('agenda');}catch(e){if(e.status!==401&&location.protocol!=='file:')showToast(e.message,'info');}
      await health;
    });
  

    // Event actions are fixed source functions; record IDs are parsed only as JSON data.
    const PG_ACTIONS=Object.freeze({
      a1: function(event,args){return pgThemeOpen();},
      a2: function(event,args){return pgThemeCancel();},
      a3: function(event,args){return pgThemeSelect(args[0]);},
      a4: function(event,args){return pgThemeChange(args[0],this.value);},
      a5: function(event,args){return pgThemeSelect(0);},
      a6: function(event,args){return pgThemeSave();},
      a7: function(event,args){return this.parentElement.remove();},
      a8: function(event,args){return handleConnectCsvFromLogin();},
      a9: function(event,args){return handleLoginSubmit(event);},
      a10: function(event,args){return openForgotPasswordModal();},
      a11: function(event,args){return togglePasswordVisibility('login-password', this);},
      a12: function(event,args){return closeModal();},
      a13: function(event,args){return handleChangeMyPasswordSubmit(event);},
      a14: function(event,args){return navigateTo(args[0]);},
      a15: function(event,args){return openChangeMyPasswordModal();},
      a16: function(event,args){return handleLogout();},
      a17: function(event,args){AppState.mobileMenuOpen = false; return renderApp();},
      a18: function(event,args){AppState.mobileMenuOpen = true; return renderApp();},
      a19: function(event,args){return navigateTo(AppState.activeTab, true);},
      a20: function(event,args){return handleConnectCsvInApp();},
      a21: function(event,args){return openAppointmentDetailModal(args[0]);},
      a22: function(event,args){return openAppointmentModal(args[0], args[1]);},
      a23: function(event,args){return openAppointmentModal(args[0], '09:00');},
      a24: function(event,args){AppState.agendaDate = addDaysISO(AppState.agendaDate, -1); return renderApp();},
      a25: function(event,args){AppState.agendaDate = this.value; return renderApp();},
      a26: function(event,args){AppState.agendaDate = addDaysISO(AppState.agendaDate, 1); return renderApp();},
      a27: function(event,args){AppState.agendaDate = getTodayISO(); return renderApp();},
      a28: function(event,args){AppState.agendaView = 'day'; return renderApp();},
      a29: function(event,args){AppState.agendaView = 'week'; return renderApp();},
      a30: function(event,args){AppState.agendaView = 'list'; return renderApp();},
      a31: function(event,args){return openBlockSlotModal();},
      a32: function(event,args){return openAppointmentModal();},
      a33: function(event,args){AppState.agendaSearch = this.value; return renderApp();},
      a34: function(event,args){AppState.agendaProfFilter = this.value; return renderApp();},
      a35: function(event,args){AppState.agendaStatusFilter = this.value; return renderApp();},
      a36: function(event,args){return handleCreateAppointmentSubmit(event);},
      a37: function(event,args){return toggleQuickPatientInline();},
      a38: function(event,args){return updateAgendamentoValorPreview();},
      a39: function(event,args){return handleCreateBlockSubmit(event);},
      a40: function(event,args){return updateAppointmentStatus(args[0], 'CONFIRMADA');},
      a41: function(event,args){return updateAppointmentStatus(args[0], 'EM_ATENDIMENTO');},
      a42: function(event,args){return updateAppointmentStatus(args[0], 'CONCLUIDA');},
      a43: function(event,args){return updateAppointmentStatus(args[0], 'NAO_COMPARECEU');},
      a44: function(event,args){return cancelAppointmentWithReason(args[0]);},
      a45: function(event,args){closeModal(); return openPepModal(args[0], args[1]);},
      a46: function(event,args){return deleteAppointmentRecord(args[0]);},
      a47: function(event,args){return submitCancelAppointment(event, args[0]);},
      a48: function(event,args){AppState.patientSearch = this.value; return renderApp();},
      a49: function(event,args){return openPatientFormModal();},
      a50: function(event,args){return openPatient360(args[0]);},
      a51: function(event,args){return openPatientFormModal(args[0]);},
      a52: function(event,args){AppState.selectedPatientId = null; return renderApp();},
      a53: function(event,args){return openPepModal(args[0]);},
      a54: function(event,args){return openPatientFormModal(args[0]);},
      a55: function(event,args){AppState.patientProfileTab = 'dados'; return renderApp();},
      a56: function(event,args){AppState.patientProfileTab = 'pep'; return renderApp();},
      a57: function(event,args){AppState.patientProfileTab = 'agenda'; return renderApp();},
      a58: function(event,args){AppState.patientProfileTab = 'fin'; return renderApp();},
      a59: function(event,args){return printPepRecord(args[0]);},
      a60: function(event,args){return handleSavePatientSubmit(event, args[0]);},
      a61: function(event,args){AppState.pepPatientFilter = this.value; return renderApp();},
      a62: function(event,args){return openPepModal();},
      a63: function(event,args){return printPepRecord(args[0]);},
      a64: function(event,args){return handleCreatePepSubmit(event, args[0]);},
      a65: function(event,args){return window.print();},
      a66: function(event,args){AppState.finTypeFilter = this.value; return renderApp();},
      a67: function(event,args){AppState.finStatusFilter = this.value; return renderApp();},
      a68: function(event,args){return openFinancialModal();},
      a69: function(event,args){return settleFinancialRecord(args[0]);},
      a70: function(event,args){return handleCreateFinancialSubmit(event);},
      a71: function(event,args){AppState.stockSearch = this.value; return renderApp();},
      a72: function(event,args){AppState.stockSupplier = this.value; return renderApp();},
      a73: function(event,args){return openStockItemModal();},
      a74: function(event,args){return openStockItemModal(args[0]);},
      a75: function(event,args){return adjustStockQty(args[0], 1);},
      a76: function(event,args){return adjustStockQty(args[0], -1);},
      a77: function(event,args){return deleteStockItem(args[0]);},
      a78: function(event,args){return handleSaveStockSubmit(event, args[0]);},
      a79: function(event,args){return deleteStockItem(args[0], true);},
      a80: function(event,args){return CsvFileEngine.downloadAllCSVs();},
      a81: function(event,args){AppState.configTab = 'csv_hub'; return renderApp();},
      a82: function(event,args){AppState.configTab = 'usuarios'; return renderApp();},
      a83: function(event,args){AppState.configTab = 'servicos'; return renderApp();},
      a84: function(event,args){AppState.configTab = 'auditoria'; return renderApp();},
      a85: function(event,args){return CsvFileEngine.importCSVFiles(this.files);},
      a86: function(event,args){return CsvFileEngine.downloadSingleCSV(args[0]);},
      a87: function(event,args){return openNewUserModal();},
      a88: function(event,args){return toggleUserActive(args[0]);},
      a89: function(event,args){return openNewServiceModal();},
      a90: function(event,args){return handleCreateUserSubmit(event);},
      a91: function(event,args){return handleCreateServiceSubmit(event);}
    });
    for(const type of ['click','change','input','submit']){
      document.addEventListener(type,event=>{
        const target=event.target instanceof Element?event.target.closest('[data-pg-'+type+']'):null;
        if(!target||!Object.hasOwn(PG_ACTIONS,target.getAttribute('data-pg-'+type)))return;
        if(type==='submit')event.preventDefault();
        const key=target.getAttribute('data-pg-'+type);
        try{
          const args=JSON.parse(target.getAttribute('data-pg-'+type+'-args')||'[]');
          Promise.resolve(PG_ACTIONS[key].call(target,event,args)).catch(err=>showToast(err.message||'Falha na operação.','error'));
        }catch(err){showToast(err.message||'Falha na operação.','error');}
      });
    }
