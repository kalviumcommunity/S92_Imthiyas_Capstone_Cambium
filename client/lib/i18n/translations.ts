export type SupportedLocale = "en" | "fr" | "de" | "es" | "zh" | "ja";

export interface LocaleMetadata {
  code: SupportedLocale;
  name: string;
  nativeName: string;
  flag: string;
  currency: string;
  currencySymbol: string;
}

export const SUPPORTED_LOCALES: LocaleMetadata[] = [
  { code: "en", name: "English", nativeName: "English (US)", flag: "🌐", currency: "USD", currencySymbol: "$" },
  { code: "fr", name: "French", nativeName: "Français", flag: "🇫🇷", currency: "EUR", currencySymbol: "€" },
  { code: "de", name: "German", nativeName: "Deutsch", flag: "🇩🇪", currency: "EUR", currencySymbol: "€" },
  { code: "es", name: "Spanish", nativeName: "Español", flag: "🇪🇸", currency: "EUR", currencySymbol: "€" },
  { code: "zh", name: "Chinese", nativeName: "简体中文", flag: "🇨🇳", currency: "CNY", currencySymbol: "¥" },
  { code: "ja", name: "Japanese", nativeName: "日本語", flag: "🇯🇵", currency: "JPY", currencySymbol: "¥" },
];

export const TRANSLATIONS: Record<SupportedLocale, Record<string, string>> = {
  en: {
    // Navigation
    "nav.dashboard": "Dashboard",
    "nav.opportunities": "Research Opportunities",
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "IRB & Ethics Compliance",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "Double-Blind Peer Review",
    "nav.audit": "Audit Log",
    "nav.publications": "Preprints & Papers",
    "nav.grants": "Grant Financials",
    "nav.settings": "Workspace Settings",
    "nav.help": "Documentation & Help",

    // Opportunities & Grants
    "opp.title": "Global Scholarly Opportunities",
    "opp.subtitle": "Search grants, calls for papers, and journals",
    "opp.search_placeholder": "Search by keyword, funder, or research domain...",
    "opp.type_all": "All Opportunities",
    "opp.type_grant": "Grants",
    "opp.type_cfp": "Calls for Papers (CFP)",
    "opp.type_journal": "Journal Special Issues",
    "opp.type_paper": "Preprint Announcements",
    "opp.fit_score": "Match Relevance",
    "opp.deadline": "Deadline",
    "opp.rolling": "Rolling Deadline",
    "opp.days_left": "days left",
    "opp.due_today": "Due Today!",
    "opp.passed": "Deadline Passed",
    "opp.bookmark": "Bookmark Opportunity",
    "opp.bookmarked": "Bookmarked",
    "opp.export_citation": "Cite & Export",
    "opp.apply_portal": "Official Funder Portal",

    // Compliance & IRB
    "comp.title": "IRB & Ethical Compliance Workspace",
    "comp.subtitle": "Draft ethics and IRB protocol records",
    "comp.protocols": "Active Protocols",
    "comp.icf_diff": "Consent Version Diffs",
    "comp.reliance": "Participating Sites",
    "comp.risk_exempt": "Exempt Review",
    "comp.risk_expedited": "Expedited Review",
    "comp.risk_full": "Full Board Review",
    "comp.status_approved": "Approved",
    "comp.status_amendment": "Under Amendment Review",
    "comp.status_renewal": "Annual Renewal Due",
    "comp.action_approve": "Sign & Approve",
    "comp.action_amend": "Submit Amendment",
    "comp.action_renew": "Process Renewal",
    "comp.optimistic_notice": "Protocol status updated (saving changes)",

    // Lab Workspace
    "lab.title": "Lab Workspace (Preview)",
    "lab.subtitle": "Sample lab preview for projects and rosters",
    "lab.projects": "Active Lab Projects",
    "lab.members": "Project Roster",
    "lab.compute_quota": "Sample Resource Preview",
    "lab.gpu_hours": "Sample Allocation",
    "lab.add_project": "Register New Project",
    "lab.project_stage_review": "In Review",
    "lab.project_stage_assay": "Experimental Assay",
    "lab.project_stage_preprint": "Preprint Published",

    // Audit Trail
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "Connected to Cambium",
    "common.offline": "Offline mode",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.",
    "common.sync_now": "Sync pending changes",
    "common.virtualized": "Compact View",
    "common.filter": "Filter",
    "common.language": "Scholarly Language",
    "common.close": "Close",
  },

  fr: {
    // Navigation
    "nav.dashboard": "Tableau de Bord",
    "nav.opportunities": "Opportunités de Recherche",
    // NEEDS_NATIVE_REVIEW: deprecated jargon & overclaims aligned to en fallback until native translation review
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "Conformité Éthique & IRB",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "Évaluation par les Pairs en Double Aveugle",
    "nav.audit": "Audit Log",
    "nav.publications": "Prépublications & Articles",
    "nav.grants": "Finances & Subventions",
    "nav.settings": "Paramètres de l'Espace",
    "nav.help": "Documentation & Aide",

    // Opportunities & Grants
    "opp.title": "Opportunités Scientifiques Mondiales",
    "opp.subtitle": "Découverte sémantique assistée par IA à travers subventions et appels à projets",
    "opp.search_placeholder": "Rechercher par mot-clé, organisme ou domaine scientifique...",
    "opp.type_all": "Toutes les Opportunités",
    "opp.type_grant": "Subventions de Recherche",
    "opp.type_cfp": "Appels à Communications (CFP)",
    "opp.type_journal": "Numéros Spéciaux de Revues",
    "opp.type_paper": "Annonces de Prépublications",
    "opp.fit_score": "Correspondance Sémantique",
    "opp.deadline": "Date Limite",
    "opp.rolling": "Date Limite Continue",
    "opp.days_left": "jours restants",
    "opp.due_today": "Échéance Aujourd'hui !",
    "opp.passed": "Date Dépassée",
    "opp.bookmark": "Sauvegarder l'Opportunité",
    "opp.bookmarked": "Sauvegardé",
    "opp.export_citation": "Citer & Exporter",
    "opp.apply_portal": "Portail Officiel du Financeur",

    // Compliance & IRB
    "comp.title": "Espace de Conformité Éthique & Réglementaire",
    "comp.subtitle": "Draft ethics and IRB protocol records", // NEEDS_NATIVE_REVIEW
    "comp.protocols": "Protocoles Actifs",
    "comp.icf_diff": "Différences de Consentement",
    "comp.reliance": "Participating Sites", // NEEDS_NATIVE_REVIEW
    "comp.risk_exempt": "Examen Dispensé",
    "comp.risk_expedited": "Examen Accéléré",
    "comp.risk_full": "Examen en Comité Plénier",
    "comp.status_approved": "Approuvé",
    "comp.status_amendment": "En Révision d'Amendement",
    "comp.status_renewal": "Renouvellement Annuel Requis",
    "comp.action_approve": "Signer & Approuver",
    "comp.action_amend": "Soumettre un Amendement",
    "comp.action_renew": "Traiter le Renouvellement",
    "comp.optimistic_notice": "Protocol status updated (saving changes)", // NEEDS_NATIVE_REVIEW

    // Lab Workspace
    "lab.title": "Espace du Laboratoire Universitaire",
    "lab.subtitle": "Sample lab preview for projects and rosters", // NEEDS_NATIVE_REVIEW
    "lab.projects": "Projets de Recherche Actifs",
    "lab.members": "Équipe Scientifique",
    "lab.compute_quota": "Sample Resource Preview", // NEEDS_NATIVE_REVIEW
    "lab.gpu_hours": "Sample Allocation", // NEEDS_NATIVE_REVIEW
    "lab.add_project": "Enregistrer un Nouveau Projet",
    "lab.project_stage_review": "En Évaluation",
    "lab.project_stage_assay": "Essai Expérimental",
    "lab.project_stage_preprint": "Prépublication Publiée",

    // Audit Trail — NEEDS_NATIVE_REVIEW
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "Synchronisé avec le Cloud Cambium",
    "common.offline": "Mode Hors Ligne Actif (Recherche de Terrain)",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.", // NEEDS_NATIVE_REVIEW
    "common.sync_now": "Sync pending changes", // NEEDS_NATIVE_REVIEW
    "common.virtualized": "Compact View", // NEEDS_NATIVE_REVIEW
    "common.filter": "Filtrer",
    "common.language": "Langue Scientifique",
    "common.close": "Fermer",
  },

  de: {
    // Navigation
    "nav.dashboard": "Dashboard",
    "nav.opportunities": "Fördermöglichkeiten",
    // NEEDS_NATIVE_REVIEW: deprecated jargon & overclaims aligned to en fallback until native translation review
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "Ethik & IRB-Konformität",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "Doppelblinde Begutachtung",
    "nav.audit": "Audit Log",
    "nav.publications": "Preprints & Publikationen",
    "nav.grants": "Drittmittelfinanzierung",
    "nav.settings": "Arbeitsbereich-Einstellungen",
    "nav.help": "Dokumentation & Hilfe",

    // Opportunities & Grants
    "opp.title": "Globale Wissenschaftsförderung",
    "opp.subtitle": "KI-gestützte semantische Entdeckung von Grants, CFPs und Fachjournalen",
    "opp.search_placeholder": "Suche nach Schlagwort, Förderer oder Fachbereich...",
    "opp.type_all": "Alle Fördermöglichkeiten",
    "opp.type_grant": "Forschungsstipendien & Grants",
    "opp.type_cfp": "Calls for Papers (CFP)",
    "opp.type_journal": "Journal-Sonderausgaben",
    "opp.type_paper": "Preprint-Ankündigungen",
    "opp.fit_score": "Semantische Passung",
    "opp.deadline": "Einreichungsfrist",
    "opp.rolling": "Laufende Frist",
    "opp.days_left": "Tage verbleibend",
    "opp.due_today": "Frist Heute!",
    "opp.passed": "Frist Abgelaufen",
    "opp.bookmark": "Fördermöglichkeit Merken",
    "opp.bookmarked": "Gemerkt",
    "opp.export_citation": "Zitieren & Exportieren",
    "opp.apply_portal": "Offizielles Förderportal",

    // Compliance & IRB
    "comp.title": "IRB & Ethik-Konformitätszentrum",
    "comp.subtitle": "Draft ethics and IRB protocol records", // NEEDS_NATIVE_REVIEW
    "comp.protocols": "Aktive Studienprotokolle",
    "comp.icf_diff": "Einwilligungsversionsvergleich",
    "comp.reliance": "Participating Sites", // NEEDS_NATIVE_REVIEW
    "comp.risk_exempt": "Befreite Begutachtung",
    "comp.risk_expedited": "Beschleunigte Begutachtung",
    "comp.risk_full": "Vollständige Prüfung",
    "comp.status_approved": "Genehmigt",
    "comp.status_amendment": "In Änderungsprüfung",
    "comp.status_renewal": "Jährliche Verlängerung Fällig",
    "comp.action_approve": "Unterzeichnen & Genehmigen",
    "comp.action_amend": "Änderungsantrag Einreichen",
    "comp.action_renew": "Verlängerung Bearbeiten",
    "comp.optimistic_notice": "Protocol status updated (saving changes)", // NEEDS_NATIVE_REVIEW

    // Lab Workspace
    "lab.title": "Universitätslabor-Arbeitsbereich",
    "lab.subtitle": "Sample lab preview for projects and rosters", // NEEDS_NATIVE_REVIEW
    "lab.projects": "Aktive Laborprojekte",
    "lab.members": "Wissenschaftliches Team",
    "lab.compute_quota": "Sample Resource Preview", // NEEDS_NATIVE_REVIEW
    "lab.gpu_hours": "Sample Allocation", // NEEDS_NATIVE_REVIEW
    "lab.add_project": "Neues Projekt Registrieren",
    "lab.project_stage_review": "In Begutachtung",
    "lab.project_stage_assay": "Experimenteller Versuch",
    "lab.project_stage_preprint": "Preprint Veröffentlicht",

    // Audit Trail — NEEDS_NATIVE_REVIEW
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "Mit Cambium Cloud Synchronisiert",
    "common.offline": "Offline-Modus Aktiv (Feldforschung)",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.", // NEEDS_NATIVE_REVIEW
    "common.sync_now": "Sync pending changes", // NEEDS_NATIVE_REVIEW
    "common.virtualized": "Compact View", // NEEDS_NATIVE_REVIEW
    "common.filter": "Filtern",
    "common.language": "Wissenschaftssprache",
    "common.close": "Schließen",
  },

  es: {
    // Navigation
    "nav.dashboard": "Panel de Control",
    "nav.opportunities": "Oportunidades de Investigación",
    // NEEDS_NATIVE_REVIEW: deprecated jargon & overclaims aligned to en fallback until native translation review
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "Cumplimiento Ético & IRB",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "Revisión por Pares Doble Ciego",
    "nav.audit": "Audit Log",
    "nav.publications": "Preprints & Publicaciones",
    "nav.grants": "Financiamiento & Subvenciones",
    "nav.settings": "Ajustes del Espacio",
    "nav.help": "Documentación & Ayuda",

    // Opportunities & Grants
    "opp.title": "Oportunidades Académicas Globales",
    "opp.subtitle": "Descubrimiento semántico con IA en fondos, convocatorias y revistas",
    "opp.search_placeholder": "Buscar por palabra clave, financiador o área temática...",
    "opp.type_all": "Todas las Oportunidades",
    "opp.type_grant": "Fondos & Subvenciones",
    "opp.type_cfp": "Convocatorias de Artículos (CFP)",
    "opp.type_journal": "Ediciones Especiales de Revistas",
    "opp.type_paper": "Anuncios de Preprints",
    "opp.fit_score": "Afinidad Semántica",
    "opp.deadline": "Fecha Límite",
    "opp.rolling": "Convocatoria Continua",
    "opp.days_left": "días restantes",
    "opp.due_today": "¡Vence Hoy!",
    "opp.passed": "Fecha Vencida",
    "opp.bookmark": "Guardar Oportunidad",
    "opp.bookmarked": "Guardado",
    "opp.export_citation": "Citar & Exportar",
    "opp.apply_portal": "Portal Oficial del Financiador",

    // Compliance & IRB
    "comp.title": "Espacio de Cumplimiento Ético e IRB",
    "comp.subtitle": "Draft ethics and IRB protocol records", // NEEDS_NATIVE_REVIEW
    "comp.protocols": "Protocolos Activos",
    "comp.icf_diff": "Comparador de Consentimiento",
    "comp.reliance": "Participating Sites", // NEEDS_NATIVE_REVIEW
    "comp.risk_exempt": "Revisión Exenta",
    "comp.risk_expedited": "Revisión Expedita",
    "comp.risk_full": "Revisión Plenaria",
    "comp.status_approved": "Aprobado",
    "comp.status_amendment": "En Revisión de Enmienda",
    "comp.status_renewal": "Renovación Anual Pendiente",
    "comp.action_approve": "Firmar & Aprobar",
    "comp.action_amend": "Presentar Enmienda",
    "comp.action_renew": "Procesar Renovación",
    "comp.optimistic_notice": "Protocol status updated (saving changes)", // NEEDS_NATIVE_REVIEW

    // Lab Workspace
    "lab.title": "Espacio de Laboratorio Universitario",
    "lab.subtitle": "Sample lab preview for projects and rosters", // NEEDS_NATIVE_REVIEW
    "lab.projects": "Proyectos Activos",
    "lab.members": "Equipo Investigador",
    "lab.compute_quota": "Sample Resource Preview", // NEEDS_NATIVE_REVIEW
    "lab.gpu_hours": "Sample Allocation", // NEEDS_NATIVE_REVIEW
    "lab.add_project": "Registrar Nuevo Proyecto",
    "lab.project_stage_review": "En Revisión",
    "lab.project_stage_assay": "Ensayo Experimental",
    "lab.project_stage_preprint": "Preprint Publicado",

    // Audit Trail — NEEDS_NATIVE_REVIEW
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "Sincronizado con la Nube Cambium",
    "common.offline": "Modo Sin Conexión Activo (Trabajo de Campo)",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.", // NEEDS_NATIVE_REVIEW
    "common.sync_now": "Sync pending changes", // NEEDS_NATIVE_REVIEW
    "common.virtualized": "Compact View", // NEEDS_NATIVE_REVIEW
    "common.filter": "Filtrar",
    "common.language": "Idioma Académico",
    "common.close": "Cerrar",
  },

  zh: {
    // Navigation
    "nav.dashboard": "仪表板",
    "nav.opportunities": "科研学术机会",
    // NEEDS_NATIVE_REVIEW: deprecated jargon & overclaims aligned to en fallback until native translation review
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "伦理与IRB合规",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "双盲同行评审",
    "nav.audit": "Audit Log",
    "nav.publications": "预印本与论文",
    "nav.grants": "科研资助资金",
    "nav.settings": "空间设置",
    "nav.help": "文档与帮助",

    // Opportunities & Grants
    "opp.title": "全球学术科研资助机会",
    "opp.subtitle": "基于AI语义的高效检索：资助课题、征稿通知与特刊",
    "opp.search_placeholder": "按关键词、资助机构或学科领域搜索...",
    "opp.type_all": "全部机会",
    "opp.type_grant": "科研基金与项目",
    "opp.type_cfp": "征文通知 (CFP)",
    "opp.type_journal": "期刊特刊",
    "opp.type_paper": "预印本公告",
    "opp.fit_score": "语义契合度",
    "opp.deadline": "截止日期",
    "opp.rolling": "常年征集",
    "opp.days_left": "天剩余",
    "opp.due_today": "今日截止！",
    "opp.passed": "已截止",
    "opp.bookmark": "收藏该机会",
    "opp.bookmarked": "已收藏",
    "opp.export_citation": "引用与导出",
    "opp.apply_portal": "资助方官方入口",

    // Compliance & IRB
    "comp.title": "医学伦理与IRB合规空间",
    "comp.subtitle": "Draft ethics and IRB protocol records", // NEEDS_NATIVE_REVIEW
    "comp.protocols": "有效伦理方案",
    "comp.icf_diff": "知情同意书比对",
    "comp.reliance": "Participating Sites", // NEEDS_NATIVE_REVIEW
    "comp.risk_exempt": "免审级别",
    "comp.risk_expedited": "快速审查",
    "comp.risk_full": "全体委员会全面审查",
    "comp.status_approved": "已获批",
    "comp.status_amendment": "修正案审查中",
    "comp.status_renewal": "待年度续期",
    "comp.action_approve": "签署并批准",
    "comp.action_amend": "提交修正案",
    "comp.action_renew": "处理续期",
    "comp.optimistic_notice": "Protocol status updated (saving changes)", // NEEDS_NATIVE_REVIEW

    // Lab Workspace
    "lab.title": "高校实验室工作区",
    "lab.subtitle": "Sample lab preview for projects and rosters", // NEEDS_NATIVE_REVIEW
    "lab.projects": "进行中科研项目",
    "lab.members": "学者花名册",
    "lab.compute_quota": "Sample Resource Preview", // NEEDS_NATIVE_REVIEW
    "lab.gpu_hours": "Sample Allocation", // NEEDS_NATIVE_REVIEW
    "lab.add_project": "登记新课题",
    "lab.project_stage_review": "评审中",
    "lab.project_stage_assay": "实验测定中",
    "lab.project_stage_preprint": "预印本已发表",

    // Audit Trail — NEEDS_NATIVE_REVIEW
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "已连接 Cambium 云端",
    "common.offline": "离线模式生效中（野外/低网速科研）",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.", // NEEDS_NATIVE_REVIEW
    "common.sync_now": "Sync pending changes", // NEEDS_NATIVE_REVIEW
    "common.virtualized": "Compact View", // NEEDS_NATIVE_REVIEW
    "common.filter": "筛选",
    "common.language": "学术语言",
    "common.close": "关闭",
  },

  ja: {
    // Navigation
    "nav.dashboard": "ダッシュボード",
    "nav.opportunities": "研究機会・助成金",
    // NEEDS_NATIVE_REVIEW: deprecated jargon & overclaims aligned to en fallback until native translation review
    "nav.graph": "Citation Graph",
    "nav.agent_reader": "Document Reader",
    "nav.compliance": "倫理審査・IRBコンプライアンス",
    "nav.lab": "Lab Workspace (Preview)",
    "nav.os": "Schedule & Planning",
    "nav.data_management": "Research Data",
    "nav.peer_review": "二重盲検査読デスク",
    "nav.audit": "Audit Log",
    "nav.publications": "プレプリント・論文",
    "nav.grants": "科研費・助成金財務",
    "nav.settings": "ワークスペース設定",
    "nav.help": "ドキュメント・ヘルプ",

    // Opportunities & Grants
    "opp.title": "世界規模の研究機会・助成金",
    "opp.subtitle": "AIによる意味論的探索：研究助成金、論文募集、学術誌特集号",
    "opp.search_placeholder": "キーワード、助成機関、研究分野で検索...",
    "opp.type_all": "すべての機会",
    "opp.type_grant": "研究助成金 (Grants)",
    "opp.type_cfp": "論文募集 (CFP)",
    "opp.type_journal": "学術誌 特集号",
    "opp.type_paper": "プレプリント告知",
    "opp.fit_score": "適合スコア",
    "opp.deadline": "締切日",
    "opp.rolling": "随時受付",
    "opp.days_left": "日残り",
    "opp.due_today": "本日締切！",
    "opp.passed": "締切終了",
    "opp.bookmark": "ブックマークに追加",
    "opp.bookmarked": "ブックマーク済",
    "opp.export_citation": "引用・エクスポート",
    "opp.apply_portal": "助成機関 公式ポータル",

    // Compliance & IRB
    "comp.title": "IRB・倫理審査コンプライアンス",
    "comp.subtitle": "Draft ethics and IRB protocol records", // NEEDS_NATIVE_REVIEW
    "comp.protocols": "承認プロトコル",
    "comp.icf_diff": "同意文書 差分表示",
    "comp.reliance": "Participating Sites", // NEEDS_NATIVE_REVIEW
    "comp.risk_exempt": "審査免除",
    "comp.risk_expedited": "迅速審査",
    "comp.risk_full": "本委員会 本審査",
    "comp.status_approved": "承認済",
    "comp.status_amendment": "変更申請 審査中",
    "comp.status_renewal": "年次更新 期限間近",
    "comp.action_approve": "署名・承認",
    "comp.action_amend": "変更申請を提出",
    "comp.action_renew": "更新手続き",
    "comp.optimistic_notice": "Protocol status updated (saving changes)", // NEEDS_NATIVE_REVIEW

    // Lab Workspace
    "lab.title": "大学研究室ワークスペース",
    "lab.subtitle": "Sample lab preview for projects and rosters", // NEEDS_NATIVE_REVIEW
    "lab.projects": "進行中研究プロジェクト",
    "lab.members": "研究者名簿",
    "lab.compute_quota": "Sample Resource Preview", // NEEDS_NATIVE_REVIEW
    "lab.gpu_hours": "Sample Allocation", // NEEDS_NATIVE_REVIEW
    "lab.add_project": "新規プロジェクト登録",
    "lab.project_stage_review": "審査中",
    "lab.project_stage_assay": "実験アッセイ中",
    "lab.project_stage_preprint": "プレプリント発表済",

    // Audit Trail — NEEDS_NATIVE_REVIEW
    "audit.title": "Hash-Chained Audit Log",
    "audit.subtitle": "SHA-256 hash-chained event records for workspace review",
    "audit.verify_all": "Check Log Integrity",
    "audit.chain_intact": "Hash Chain Intact",
    "audit.virtualized_stream": "Audit Log Entries",
    "audit.dom_savings": "Showing visible entries only",

    // General & Offline
    "common.online": "Cambium クラウドと同期中",
    "common.offline": "オフラインモード稼働中（現地調査・フィールドワーク）",
    "common.offline_desc": "Saved locally in this browser. Changes sync when you reconnect.", // NEEDS_NATIVE_REVIEW
    "common.sync_now": "Sync pending changes", // NEEDS_NATIVE_REVIEW
    "common.virtualized": "Compact View", // NEEDS_NATIVE_REVIEW
    "common.filter": "フィルター",
    "common.language": "学術言語設定",
    "common.close": "閉じる",
  },
};
