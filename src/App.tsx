"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutDashboard, ShoppingCart, Package, Users, Wallet, BarChart3, Settings,
  Search, Plus, LogOut, Store, Truck, FileText, RefreshCw, Trash2, X, Menu,
  Download, AlertTriangle, Pencil, ArrowUpRight, ArrowDownRight, CircleDollarSign,
  CreditCard, CalendarDays, ChevronRight, Boxes, ReceiptText, Sparkles, Megaphone, Target, MousePointerClick
} from "lucide-react";

type Resource = "products" | "customers" | "suppliers" | "sales" | "expenses" | "invoices" | "stock_movements" | "quotes" | "quote_items" | "purchases" | "purchase_items";
type Page = Resource | "home" | "reports" | "marketing" | "settings" | "audit";
type Row = Record<string, any>;
type Field = { key: string; label: string; type?: string; required?: boolean; options?: string[] };

const modules: { key: Resource; label: string; icon: any; fields: Field[] }[] = [
  { key: "sales", label: "Ventes", icon: ShoppingCart, fields: [
    { key: "reference", label: "Référence", required: true }, { key: "customer_id", label: "Client" },
    { key: "subtotal", label: "Sous-total", type: "number" }, { key: "discount", label: "Remise", type: "number" }, { key: "total", label: "Montant total", type: "number", required: true },
    { key: "payment_method", label: "Mode de paiement", options: ["cash", "mobile_money", "bank", "card"] },
    { key: "payment_status", label: "Statut", options: ["paid", "pending", "partial", "cancelled"] }, { key: "notes", label: "Notes" }
  ]},
  { key: "products", label: "Produits & stocks", icon: Package, fields: [
    { key: "name", label: "Nom du produit", required: true }, { key: "sku", label: "Référence / SKU" },
    { key: "category", label: "Catégorie" }, { key: "unit", label: "Unité" },
    { key: "purchase_price", label: "Prix d'achat", type: "number" }, { key: "selling_price", label: "Prix de vente", type: "number" },
    { key: "stock_quantity", label: "Quantité en stock", type: "number" }, { key: "alert_threshold", label: "Seuil d'alerte", type: "number" }
  ]},
  { key: "customers", label: "Clients", icon: Users, fields: [
    { key: "name", label: "Nom du client", required: true }, { key: "phone", label: "Téléphone" },
    { key: "email", label: "Email", type: "email" }, { key: "address", label: "Adresse" }, { key: "notes", label: "Notes" }
  ]},
  { key: "suppliers", label: "Fournisseurs", icon: Truck, fields: [
    { key: "name", label: "Nom du fournisseur", required: true }, { key: "phone", label: "Téléphone" },
    { key: "email", label: "Email", type: "email" }, { key: "address", label: "Adresse" }, { key: "notes", label: "Notes" }
  ]},
  { key: "invoices", label: "Factures", icon: FileText, fields: [
    { key: "reference", label: "Référence facture", required: true }, { key: "sale_id", label: "Vente associée" }, { key: "status", label: "Statut", options: ["draft", "sent", "paid", "overdue", "cancelled"] },
    { key: "due_date", label: "Date d'échéance", type: "date" }
  ]},
  { key: "quotes", label: "Devis", icon: FileText, fields: [
    { key: "reference", label: "Référence devis", required: true }, { key: "customer_id", label: "Client" },
    { key: "status", label: "Statut", options: ["draft","sent","accepted","rejected","expired","converted"] },
    { key: "subtotal", label: "Sous-total", type: "number" }, { key: "discount", label: "Remise", type: "number" }, { key: "total", label: "Total", type: "number" },
    { key: "valid_until", label: "Valide jusqu'au", type: "date" }, { key: "notes", label: "Notes" }
  ]},
  { key: "quote_items", label: "Lignes de devis", icon: FileText, fields: [
    { key: "quote_id", label: "Devis", required: true }, { key: "product_id", label: "Produit" },
    { key: "description", label: "Désignation", required: true }, { key: "quantity", label: "Quantité", type: "number", required: true },
    { key: "unit_price", label: "Prix unitaire", type: "number", required: true }, { key: "line_total", label: "Total ligne", type: "number", required: true }
  ]},
  { key: "purchases", label: "Achats & approvisionnements", icon: Truck, fields: [
    { key: "reference", label: "Référence achat", required: true }, { key: "supplier_id", label: "Fournisseur" },
    { key: "status", label: "Statut", options: ["draft","ordered","cancelled"] },
    { key: "subtotal", label: "Sous-total", type: "number" }, { key: "total", label: "Total", type: "number" },
    { key: "purchase_date", label: "Date d'achat", type: "date" }, { key: "expected_date", label: "Livraison prévue", type: "date" }, { key: "notes", label: "Notes" }
  ]},
  { key: "purchase_items", label: "Lignes d'achat", icon: Package, fields: [
    { key: "purchase_id", label: "Commande d'achat", required: true }, { key: "product_id", label: "Produit", required: true },
    { key: "description", label: "Désignation", required: true }, { key: "quantity", label: "Quantité", type: "number", required: true },
    { key: "unit_cost", label: "Coût unitaire", type: "number", required: true }, { key: "line_total", label: "Total ligne", type: "number", required: true }
  ]},
  { key: "expenses", label: "Dépenses", icon: Wallet, fields: [
    { key: "label", label: "Libellé", required: true }, { key: "category", label: "Catégorie" },
    { key: "amount", label: "Montant", type: "number", required: true }, { key: "payment_method", label: "Mode de paiement", options: ["cash", "mobile_money", "bank", "card"] },
    { key: "expense_date", label: "Date", type: "date" }, { key: "notes", label: "Notes" }
  ]},
  { key: "stock_movements", label: "Mouvements de stock", icon: RefreshCw, fields: [
    { key: "product_id", label: "Produit", required: true }, { key: "movement_type", label: "Type", options: ["in", "out", "adjustment"] },
    { key: "quantity", label: "Quantité", type: "number", required: true }, { key: "reason", label: "Motif" }, { key: "reference", label: "Référence" }
  ]}
];

const money = (v: unknown, currency = "CDF") => new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(v || 0));
const dateLabel = (v: string) => v ? new Date(v).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const statusLabels: Record<string, string> = { accepted: "Accepté", rejected: "Refusé", expired: "Expiré", converted: "Converti", ordered: "Commandé", received: "Réceptionné", paid: "Payée", pending: "En attente", partial: "Partielle", cancelled: "Annulée", draft: "Brouillon", sent: "Envoyée", overdue: "En retard", cash: "Espèces", mobile_money: "Mobile Money", bank: "Banque", card: "Carte", in: "Entrée", out: "Sortie", adjustment: "Ajustement" };
const statusLabel = (v: string) => statusLabels[v] || v || "—";

export default function App() {
  const supabase = useMemo(() => { try { return createClient(); } catch { return null; } }, []);
  const [session, setSession] = useState(false);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false); const [authError, setAuthError] = useState("");
  const [authView, setAuthView] = useState<"landing" | "login" | "signup" | "forgot">("landing");
  const [fullName, setFullName] = useState(""); const [companyName, setCompanyName] = useState(""); const [country, setCountry] = useState("CD"); const [currencyChoice, setCurrencyChoice] = useState("CDF"); const [authNotice, setAuthNotice] = useState("");
  const [page, setPage] = useState<Page>("home"); const [rows, setRows] = useState<Row[]>([]);
  const [all, setAll] = useState<Record<string, Row[]>>({});
  const [profile, setProfile] = useState<Row | null>(null); const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [modal, setModal] = useState(false); const [form, setForm] = useState<Row>({});
  const [editing, setEditing] = useState<string | null>(null); const [mobile, setMobile] = useState(false);
  const [saleLines, setSaleLines] = useState<Row[]>([]); const [initialPayment, setInitialPayment] = useState("0");
  const current = modules.find(m => m.key === page); const currency = profile?.tenants?.currency || "CDF";
  const load = async (resource: Resource) => {
    const response = await fetch("/api/" + resource); const json = await response.json();
    if (!response.ok) throw new Error(json.error || "Erreur de chargement");
    return json.data || [];
  };
  const refreshAll = async () => {
    setBusy(true); setError("");
    try {
      const entries = await Promise.all(modules.map(async m => [m.key, await load(m.key)] as const));
      setAll(Object.fromEntries(entries));
      if (current) setRows(Object.fromEntries(entries)[current.key] || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de chargement"); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!supabase) { setAuthError("Ajoute les variables Supabase dans Render pour activer la connexion."); return; }
    supabase.auth.getSession().then(({ data }) => setSession(!!data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(!!s));
    return () => subscription.unsubscribe();
  }, [supabase]);
  useEffect(() => {
    if (!session || !supabase) return;
    supabase.from("profiles").select("tenant_id,full_name,role,tenants(name,currency,country)").single()
      .then(({ data }) => setProfile(data as Row | null));
    refreshAll();
  }, [session, supabase]);
  useEffect(() => { if (current && session) load(current.key).then(setRows).catch(e => setError(e.message)); }, [page, session]);
  async function signIn(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return; setAuthBusy(true); setAuthError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError("Connexion impossible. Vérifie ton email et ton mot de passe.");
    setAuthBusy(false);
  }
  async function signUp(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return; setAuthBusy(true); setAuthError(""); setAuthNotice("");
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, company_name: companyName, country, currency: currencyChoice } } });
    if (error) setAuthError(error.message); else { setAuthNotice("Inscription enregistrée. Vérifie ton email pour confirmer ton adresse."); setAuthView("login"); }
    setAuthBusy(false);
  }
  async function resetPassword(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return; setAuthBusy(true); setAuthError(""); setAuthNotice("");
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) setAuthError(error.message); else setAuthNotice("Si cette adresse existe, un lien de réinitialisation a été envoyé.");
    setAuthBusy(false);
  }
  async function signOut() { await supabase?.auth.signOut(); setSession(false); setProfile(null); setAll({}); }
  function openCreate() {
    const defaults: Row = {};
    if (current?.key === "sales") { defaults.reference = "VTE-" + Date.now().toString().slice(-8); defaults.payment_method = "cash"; defaults.discount = 0; defaults.notes = ""; setSaleLines([{ product_id: "", description: "", quantity: 1, unit_price: 0 }]); setInitialPayment("0"); }
    if (current?.key === "purchases") { defaults.reference = "ACH-" + Date.now().toString().slice(-8); defaults.status = "draft"; defaults.purchase_date = new Date().toISOString().slice(0,10); defaults.subtotal = 0; defaults.total = 0; }
    if (current?.key === "quotes") { defaults.reference = "DEV-" + Date.now().toString().slice(-8); defaults.status = "draft"; defaults.subtotal = 0; defaults.discount = 0; defaults.total = 0; }
    if (current?.key === "expenses") defaults.expense_date = new Date().toISOString().slice(0,10);
    if (current?.key === "stock_movements") { defaults.movement_type = "in"; defaults.quantity = 1; }
    if (current?.key === "products") { defaults.unit = "pièce"; defaults.stock_quantity = 0; defaults.alert_threshold = 0; defaults.purchase_price = 0; defaults.selling_price = 0; }
    setForm(defaults); setEditing(null); setModal(true);
  }
  function openEdit(row: Row) { setForm({ ...row }); setEditing(row.id); setModal(true); }
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!current) return; setBusy(true); setError("");
    const payload: Row = { ...form }; delete payload.id; delete payload.tenant_id; delete payload.created_at;
    if (current.key === "sales" && !editing) { payload.items = saleLines.map(line => ({ ...line, product_id: line.product_id || null, description: line.description || (products.find(p => p.id === line.product_id)?.name || "Article") })); payload.initial_payment = Number(initialPayment || 0); }
    for (const k of ["purchase_price", "selling_price", "stock_quantity", "alert_threshold", "total", "amount", "quantity"])
      if (payload[k] !== undefined && payload[k] !== "") payload[k] = Number(payload[k]);
    try {
      const response = await fetch("/api/" + current.key, {
        method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { id: editing, values: payload } : payload)
      });
      const json = await response.json(); if (!response.ok) throw new Error(json.error || "Enregistrement impossible");
      setModal(false); setForm({}); setEditing(null); await refreshAll();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Supprimer cet élément ? Cette action est irréversible.")) return;
    try { const r = await fetch("/api/" + current?.key + "?id=" + id, { method: "DELETE" }); const j = await r.json(); if (!r.ok) throw new Error(j.error); await refreshAll(); }
    catch (e) { setError(e instanceof Error ? e.message : "Suppression impossible"); }
  }
  const visible = rows.filter(r => JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
  const sales = all.sales || []; const expenses = all.expenses || []; const products = all.products || [];
  const revenue = sales.filter(s => s.payment_status !== "cancelled").reduce((n, s) => n + Number(s.total || 0), 0);
  const costs = expenses.reduce((n, x) => n + Number(x.amount || 0), 0);
  const lowStock = products.filter(p => Number(p.stock_quantity || 0) <= Number(p.alert_threshold || 0));
  const pending = sales.filter(s => ["pending", "partial"].includes(s.payment_status)).reduce((n, s) => n + Math.max(0, Number(s.total || 0) - (s.sale_payments || []).reduce((paid: number, p: Row) => paid + Number(p.amount || 0), 0)), 0);
  const chart = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i)); const key = d.toDateString();
    const value = sales.filter(s => new Date(s.created_at).toDateString() === key).reduce((n, s) => n + Number(s.total || 0), 0);
    return { label: d.toLocaleDateString("fr-FR", { weekday: "short" }), value };
  });
  const maxChart = Math.max(1, ...chart.map(x => x.value));

  if (!session && authView === "landing") return <main className="marketing">
    <nav className="marketing-nav"><div className="brand"><span className="brand-mark"><Store size={20}/></span><b>Gestion Pro <small>AFRICA</small></b></div><div><button className="nav-link" onClick={() => setAuthView("login")}>Connexion</button><button className="btn primary" onClick={() => setAuthView("signup")}>Commencer gratuitement</button></div></nav>
    <section className="hero"><div className="hero-copy"><span className="hero-pill">LA GESTION SIMPLE DES PME AFRICAINES</span><h1>Votre entreprise.<br/><em>En mieux.</em></h1><p>Ventes, stocks, clients et finances : pilotez toute votre activité depuis une seule plateforme conçue pour les entrepreneurs africains.</p><div className="hero-actions"><button className="btn primary" onClick={() => setAuthView("signup")}>Créer mon compte <ArrowUpRight size={16}/></button><button className="btn light" onClick={() => setAuthView("login")}>J'ai déjà un compte</button></div><p className="subtle">✓ Simple à utiliser　 ✓ Sécurisé　 ✓ Adapté au mobile</p></div><div className="hero-art"><div className="hero-art-icon"><Store size={65}/></div><div className="hero-stat"><b>Tout votre business</b><small>au même endroit</small></div></div></section>
    <section className="features"><h2>Tout ce qu'il faut pour gérer votre activité.</h2><div className="feature-grid"><article><Package/><h3>Stocks & produits</h3><p>Suivez les quantités et les alertes de réapprovisionnement.</p></article><article><ShoppingCart/><h3>Ventes & factures</h3><p>Enregistrez les ventes et suivez les paiements.</p></article><article><Users/><h3>Clients & fournisseurs</h3><p>Centralisez vos contacts et leur historique.</p></article><article><BarChart3/><h3>Rapports & finances</h3><p>Visualisez recettes, dépenses et performances.</p></article></div></section><section className="pricing" id="tarifs"><p className="kicker">DES OFFRES POUR CHAQUE ÉTAPE</p><h2>Commencez simplement. Grandissez sereinement.</h2><div className="pricing-grid"><article><small>ESSENTIEL</small><h3>Gratuit</h3><p>Pour découvrir et organiser votre activité.</p><ul><li>Produits et clients</li><li>Ventes et dépenses</li><li>Tableau de bord de base</li></ul><button className="btn light" onClick={() => setAuthView("signup")}>Commencer gratuitement</button></article><article className="featured-plan"><small>POUR LES PME</small><h3>Pro</h3><p>Pour piloter une activité en croissance.</p><ul><li>Gestion commerciale</li><li>Rapports et exports</li><li>Stocks et factures</li></ul><button className="btn primary" onClick={() => setAuthView("signup")}>Créer un compte</button></article><article><small>ÉQUIPES</small><h3>Business</h3><p>Pour les entreprises avec plusieurs collaborateurs.</p><ul><li>Multi-utilisateurs à venir</li><li>Accès avancés à venir</li><li>Accompagnement à venir</li></ul><button className="btn light" onClick={() => setAuthView("signup")}>Nous rejoindre</button></article></div><p className="pricing-note">Offres présentées à titre indicatif. Les abonnements et paiements en ligne ne sont pas encore activés.</p></section><footer className="marketing-footer">© {new Date().getFullYear()} Gestion Pro Africa</footer></main>;
  if (!session) return <main className="auth-screen"><form className="auth-card" onSubmit={authView === "signup" ? signUp : authView === "forgot" ? resetPassword : signIn}>
    <button type="button" className="back-home" onClick={() => setAuthView("landing")}>← Retour à l'accueil</button><div className="brand-mark"><Store size={23}/></div><p className="kicker">GESTION PRO AFRICA</p>
    <h1>{authView === "signup" ? "Crée ton espace." : authView === "forgot" ? "Mot de passe oublié ?" : "Bienvenue à bord."}</h1>
    <p className="subtle">{authView === "signup" ? "Configure ton compte et ton entreprise." : "Connecte-toi pour piloter ton activité."}</p>
    {authError && <div className="error">{authError}</div>}{authNotice && <div className="success-note">{authNotice}</div>}
    {authView === "signup" && <><label>Nom complet<input required value={fullName} onChange={e => setFullName(e.target.value)} /></label><label>Nom de l'entreprise<input required value={companyName} onChange={e => setCompanyName(e.target.value)} /></label><div className="form-grid"><label>Pays<select value={country} onChange={e => {setCountry(e.target.value);setCurrencyChoice(e.target.value === "CD" ? "CDF" : e.target.value === "CM" ? "XAF" : "XOF");}}><option value="CD">RD Congo</option><option value="CG">Congo</option><option value="CI">Côte d'Ivoire</option><option value="SN">Sénégal</option><option value="CM">Cameroun</option><option value="BJ">Bénin</option><option value="OTHER">Autre</option></select></label><label>Devise<select value={currencyChoice} onChange={e => setCurrencyChoice(e.target.value)}><option>CDF</option><option>XAF</option><option>XOF</option><option>USD</option><option>EUR</option></select></label></div></>}
    <label>Adresse e-mail<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nom@entreprise.com"/></label>
    {authView !== "forgot" && <label>Mot de passe<input type="password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="8 caractères minimum"/></label>}
    <button className="btn primary wide" disabled={authBusy || !supabase}>{authBusy ? "Patiente…" : authView === "signup" ? "Créer mon compte" : authView === "forgot" ? "Envoyer le lien" : "Se connecter"}</button>
    {authView === "login" && <button type="button" className="auth-text-btn" onClick={() => setAuthView("forgot")}>Mot de passe oublié ?</button>}
    <div className="auth-switch">{authView === "signup" ? <>Déjà inscrit ? <button type="button" onClick={() => setAuthView("login")}>Se connecter</button></> : <>Pas encore de compte ? <button type="button" onClick={() => setAuthView("signup")}>Créer un compte</button></>}</div>
  </form></main>;

  return <div className="app-shell">
    <aside className={mobile ? "sidebar show" : "sidebar"}>
      <div className="brand"><span className="brand-mark"><Store size={20}/></span><b>Gestion Pro <small>AFRICA</small></b><button className="mobile-only icon-btn" onClick={() => setMobile(false)}><X/></button></div>
      <div className="tenant-box"><b>{profile?.tenants?.name?.slice(0, 2)?.toUpperCase() || "GP"}</b><span>{profile?.tenants?.name || "Mon entreprise"}<small>{profile?.role || "Espace de travail"}</small></span><ChevronRight size={15}/></div>
      <p className="nav-title">ESPACE DE TRAVAIL</p>
      <NavButton active={page === "home"} icon={LayoutDashboard} label="Vue d'ensemble" onClick={() => { setPage("home"); setMobile(false); }}/>
      <p className="nav-title nav-gap">GESTION</p>
      {modules.map(m => <NavButton key={m.key} active={page === m.key} icon={m.icon} label={m.label} onClick={() => { setPage(m.key); setMobile(false); }}/>)}
      <p className="nav-title nav-gap">DÉVELOPPEMENT</p><NavButton active={page === "marketing"} icon={Megaphone} label="Marketing & campagnes" onClick={() => { setPage("marketing"); setMobile(false); }}/><p className="nav-title nav-gap">ANALYSE & COMPTE</p>
      <NavButton active={page === "reports"} icon={BarChart3} label="Rapports" onClick={() => { setPage("reports"); setMobile(false); }}/>
      <NavButton active={page === "settings"} icon={Settings} label="Paramètres" onClick={() => { setPage("settings"); setMobile(false); }}/><NavButton active={page === "audit"} icon={FileText} label="Journal d’activité" onClick={() => { setPage("audit"); setMobile(false); }}/>
      <div className="sidebar-bottom"><button className="nav-item" onClick={signOut}><LogOut/>Déconnexion</button><small>Gestion Pro Africa · Espace sécurisé</small></div>
    </aside>
    <section className="main-area">
      <header className="topbar"><button className="mobile-only icon-btn" onClick={() => setMobile(true)}><Menu/></button><span>Workspace <b>/ {current?.label || ({ home: "Vue d'ensemble", reports: "Rapports", marketing: "Marketing & campagnes", settings: "Paramètres", audit: "Journal d’activité" } as Record<string,string>)[page]}</b></span><div className="top-actions"><span className="live-dot"/>Données synchronisées<button className="avatar" onClick={signOut}>{profile?.full_name?.slice(0,1) || "A"}</button></div></header>
      <main className="content">
        {error && <div className="error">{error}<button onClick={() => setError("")}>×</button></div>}
        {page === "home" && <Dashboard profile={profile} currency={currency} revenue={revenue} costs={costs} pending={pending} sales={sales} expenses={expenses} products={products} lowStock={lowStock} chart={chart} maxChart={maxChart} busy={busy} onRefresh={refreshAll} onNavigate={setPage}/>}
        {current && <><div className="page-heading"><div><p className="kicker">GESTION COMMERCIALE</p><h1>{current.label}</h1><p className="subtle">Consulte, recherche et mets à jour les données de ton entreprise.</p></div><div className="heading-actions"><button className="btn light" onClick={() => exportCsv(visible, current.fields, current.label)}><Download size={16}/> Exporter</button><button className="btn primary" onClick={openCreate}><Plus size={17}/> Ajouter</button></div></div>
          <div className="panel data-panel"><div className="toolbar"><div className="searchbox"><Search size={17}/><input placeholder="Rechercher dans les données…" value={query} onChange={e => setQuery(e.target.value)}/></div><button className="btn light" onClick={() => load(current.key).then(setRows)}><RefreshCw size={15}/> Actualiser</button></div>
          {busy ? <p className="subtle">Chargement…</p> : visible.length === 0 ? <div className="empty"><Boxes size={32}/><b>Aucun résultat</b><p>Ajoute ton premier élément ou modifie ta recherche.</p></div> :
            <div className="table-scroll"><table><thead><tr>{current.fields.map(f => <th key={f.key}>{f.label}</th>)}<th>Créé le</th><th>Actions</th></tr></thead><tbody>
              {visible.map(row => <tr key={row.id}>{current.fields.map(f => <td key={f.key}>{f.key === "customer_id" ? ((all.customers || []).find((x: Row) => x.id === row.customer_id)?.name || "Client comptoir") : f.key === "supplier_id" ? ((all.suppliers || []).find((x: Row) => x.id === row.supplier_id)?.name || "—") : f.key === "quote_id" ? ((all.quotes || []).find((x: Row) => x.id === row.quote_id)?.reference || "—") : f.key === "purchase_id" ? ((all.purchases || []).find((x: Row) => x.id === row.purchase_id)?.reference || "—") : f.key === "product_id" ? ((all.products || []).find((x: Row) => x.id === row.product_id)?.name || "Produit supprimé") : f.key === "sale_id" ? ((all.sales || []).find((x: Row) => x.id === row.sale_id)?.reference || "—") : f.key.includes("price") || ["total","subtotal","discount","amount","line_total","unit_price","unit_cost"].includes(f.key) ? money(row[f.key], currency) : f.key.includes("date") || f.key === "created_at" ? dateLabel(row[f.key]) : ["status","payment_status","payment_method","movement_type"].includes(f.key) ? <span className={"status status-" + (row[f.key] || "default")}>{statusLabel(row[f.key])}</span> : String(row[f.key] ?? "—")}</td>)}<td>{dateLabel(row.created_at)}</td><td><div className="row-actions">{current.key === "quotes" && row.status === "accepted" && <button className="icon-btn" title="Convertir en vente" onClick={async()=>{const reference=window.prompt("Référence de la vente","VTE-"+Date.now().toString().slice(-8));if(!reference)return;const payment=window.prompt("Montant encaissé maintenant ("+currency+")","0");if(payment===null)return;const amount=Number(payment.replace(",","."));if(!Number.isFinite(amount)||amount<0){setError("Montant encaissé invalide.");return;}const r=await fetch("/api/quotes/"+row.id+"/convert",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reference,payment_method:"cash",initial_payment:amount})});const j=await r.json();if(!r.ok){setError(j.error||"Conversion impossible.");return;}setError("");await refreshAll();setPage("sales");}}><ShoppingCart size={15}/></button>}{current.key === "purchases" && row.status !== "received" && row.status !== "cancelled" && <button className="icon-btn" title="Réceptionner et ajouter au stock" onClick={async()=>{if(!confirm("Confirmer la réception ? Les quantités seront ajoutées au stock."))return;const r=await fetch("/api/purchases/"+row.id+"/receive",{method:"POST"});const j=await r.json();if(!r.ok){setError(j.error||"Réception impossible.");return;}setError("");await refreshAll();}}><Package size={15}/></button>}{current.key === "sales" && row.payment_status !== "paid" && row.payment_status !== "cancelled" && <button className="icon-btn" title="Enregistrer un encaissement" onClick={async()=>{const amount=window.prompt("Montant encaissé ("+currency+")");if(!amount)return;const value=Number(amount.replace(",","."));if(!Number.isFinite(value)||value<=0){setError("Montant invalide.");return;}const r=await fetch("/api/sales/"+row.id+"/payments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount:value,payment_method:"cash"})});const j=await r.json();if(!r.ok){setError(j.error||"Encaissement impossible.");return;}setError("");await refreshAll();}}><CreditCard size={15}/></button>}{current.key !== "sales" && <><button className="icon-btn" title="Modifier" onClick={() => openEdit(row)}><Pencil size={15}/></button><button className="icon-btn danger" title="Supprimer" onClick={() => remove(row.id)}><Trash2 size={15}/></button></>}</div></td></tr>)}
            </tbody></table></div>}
          <div className="table-foot">{visible.length} élément(s) affiché(s) <span>Limite actuelle : 500 lignes</span></div></div></>}
        {page === "marketing" && <MarketingPage currency={currency}/>}{page === "reports" && <Reports sales={sales} expenses={expenses} products={products} currency={currency} revenue={revenue} costs={costs} chart={chart} maxChart={maxChart} onExport={() => exportCsv(sales, modules[0].fields, "rapport-ventes")}/>}
        {page === "settings" && <SettingsPage profile={profile} currency={currency}/>}
        {page === "audit" && <AuditPage/>}
        <footer>© {new Date().getFullYear()} Gestion Pro Africa · Conçu pour les entreprises africaines.</footer>
      </main>
    </section>
    {modal && current && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setModal(false)}><form className="modal-card" onSubmit={save}>
      <div className="modal-title"><div><p className="kicker">{editing ? "MODIFICATION" : "NOUVEL ENREGISTREMENT"}</p><h2>{editing ? "Modifier" : "Ajouter"} · {current.label}</h2></div><button type="button" className="icon-btn" onClick={() => setModal(false)}><X/></button></div>
      <div className="form-grid">{current.fields.filter(f => !(current.key === "sales" && !editing && ["subtotal","total","payment_status"].includes(f.key))).map(f => <label key={f.key}>{f.label}{f.key === "supplier_id" ? <select value={form.supplier_id || ""} onChange={e => setForm({ ...form, supplier_id: e.target.value || null })}><option value="">Fournisseur non renseigné</option>{(all.suppliers || []).map((x: Row) => <option key={x.id} value={x.id}>{x.name}</option>)}</select> : f.key === "quote_id" ? <select required value={form.quote_id || ""} onChange={e => setForm({ ...form, quote_id: e.target.value })}><option value="">Choisir un devis</option>{(all.quotes || []).map((x: Row) => <option key={x.id} value={x.id}>{x.reference}</option>)}</select> : f.key === "purchase_id" ? <select required value={form.purchase_id || ""} onChange={e => setForm({ ...form, purchase_id: e.target.value })}><option value="">Choisir un achat</option>{(all.purchases || []).map((x: Row) => <option key={x.id} value={x.id}>{x.reference}</option>)}</select> : f.key === "customer_id" ? <select value={form.customer_id || ""} onChange={e => setForm({ ...form, customer_id: e.target.value || null })}><option value="">Client comptoir / non renseigné</option>{(all.customers || []).map((x: Row) => <option key={x.id} value={x.id}>{x.name}{x.phone ? " · " + x.phone : ""}</option>)}</select> : f.key === "sale_id" ? <select value={form.sale_id || ""} onChange={e => setForm({ ...form, sale_id: e.target.value || null })}><option value="">Facture sans vente liée</option>{(all.sales || []).map((x: Row) => <option key={x.id} value={x.id}>{x.reference} · {money(x.total, currency)}</option>)}</select> : f.key === "product_id" ? <select required={f.required} value={form.product_id || ""} onChange={e => setForm({ ...form, product_id: e.target.value })}><option value="">Choisir un produit</option>{(all.products || []).map((x: Row) => <option key={x.id} value={x.id}>{x.name} · Stock : {x.stock_quantity} {x.unit || ""}</option>)}</select> : f.options ? <select required={f.required} value={form[f.key] || f.options[0]} onChange={e => setForm({ ...form, [f.key]: e.target.value })}>{f.options.map(o => <option key={o} value={o}>{statusLabel(o)}</option>)}</select> : <input required={f.required} min={f.type === "number" ? (["total","subtotal","discount","amount","purchase_price","selling_price","stock_quantity","alert_threshold","quantity"].includes(f.key) ? "0" : undefined) : undefined} type={f.type || "text"} step={f.type === "number" ? "0.001" : undefined} value={form[f.key] ?? ""} onChange={e => { const next = { ...form, [f.key]: e.target.value }; if (current.key === "sales" && ["subtotal","discount"].includes(f.key)) next.total = Math.max(0, Number(next.subtotal || 0) - Number(next.discount || 0)); if (["quote_items","purchase_items"].includes(current.key) && ["quantity","unit_price","unit_cost"].includes(f.key)) { const price = Number(next.unit_price ?? next.unit_cost ?? 0); next.line_total = Number(next.quantity || 0) * price; } setForm(next); }}/>}</label>)}</div>
      {current.key === "sales" && !editing && <section className="sale-lines-editor"><div className="panel-head"><div><h3>Articles de la vente</h3><p>Le stock sera déduit automatiquement à la validation.</p></div><button type="button" className="btn light" onClick={() => setSaleLines([...saleLines,{product_id:"",description:"",quantity:1,unit_price:0}])}><Plus size={15}/> Ajouter une ligne</button></div>{saleLines.map((line,index)=><div className="sale-line" key={index}><label>Produit<select value={line.product_id} onChange={e=>{const p=products.find(x=>x.id===e.target.value);setSaleLines(saleLines.map((v,i)=>i===index?{...v,product_id:e.target.value,description:p?.name||"",unit_price:Number(p?.selling_price||0)}:v));}}><option value="">Article libre (sans stock)</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · Stock {p.stock_quantity}</option>)}</select></label><label>Quantité<input type="number" min="0.001" step="0.001" required value={line.quantity} onChange={e=>setSaleLines(saleLines.map((v,i)=>i===index?{...v,quantity:Number(e.target.value)}:v))}/></label><label>Prix unitaire<input type="number" min="0" step="0.01" required value={line.unit_price} onChange={e=>setSaleLines(saleLines.map((v,i)=>i===index?{...v,unit_price:Number(e.target.value)}:v))}/></label><b>{money(Number(line.quantity||0)*Number(line.unit_price||0),currency)}</b>{saleLines.length>1&&<button type="button" className="icon-btn danger" onClick={()=>setSaleLines(saleLines.filter((_,i)=>i!==index))}><Trash2 size={15}/></button>}</div>)}<div className="sale-totals"><label>Montant reçu maintenant<input type="number" min="0" step="0.01" value={initialPayment} onChange={e=>setInitialPayment(e.target.value)}/></label><div><small>Total estimé</small><strong>{money(Math.max(0,saleLines.reduce((n,l)=>n+Number(l.quantity||0)*Number(l.unit_price||0),0)-Number(form.discount||0)),currency)}</strong></div></div></section>}
      <div className="modal-actions"><button type="button" className="btn light" onClick={() => setModal(false)}>Annuler</button><button className="btn primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form></div>}
  </div>;
}

function NavButton({ active, icon: Icon, label, onClick }: any) { return <button className={active ? "nav-item selected" : "nav-item"} onClick={onClick}><Icon size={18}/>{label}</button>; }
function exportCsv(rows: Row[], fields: Field[], name: string) {
  const quote = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = [fields.map(f => quote(f.label)).join(";"), ...rows.map(r => fields.map(f => quote(r[f.key])).join(";"))].join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".csv"; a.click(); URL.revokeObjectURL(url);
}
function Dashboard({ profile, currency, revenue, costs, pending, sales, expenses, products, lowStock, chart, maxChart, busy, onRefresh, onNavigate }: any) {
  const profit = revenue - costs;
  return <>
    <div className="page-heading"><div><p className="kicker">{new Date().toLocaleDateString("fr-FR", { weekday: "long" }).toUpperCase()} · PILOTAGE DE VOTRE ACTIVITÉ</p><h1>Bonjour{profile?.full_name ? ", " + profile.full_name.split(" ")[0] : ""} 👋</h1><p className="subtle">Voici ce qui se passe dans votre entreprise aujourd'hui.</p></div><button className="btn light" onClick={onRefresh}><RefreshCw size={15}/> {busy ? "Actualisation…" : "Actualiser"}</button></div>
    <div className="metric-grid">
      <Metric icon={CircleDollarSign} label="Chiffre d'affaires" value={money(revenue, currency)} tone="purple" note="Total des ventes enregistrées"/>
      <Metric icon={ArrowDownRight} label="Dépenses" value={money(costs, currency)} tone="orange" note="Dépenses enregistrées"/>
      <Metric icon={ArrowUpRight} label="Solde estimé" value={money(profit, currency)} tone="green" note="CA moins dépenses"/>
      <Metric icon={CreditCard} label="À encaisser" value={money(pending, currency)} tone="blue" note="Ventes en attente ou partielles"/>
    </div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-head"><div><h2>Activité commerciale</h2><p>Montant des ventes sur les 7 derniers jours</p></div><span className="period-pill"><CalendarDays size={14}/> 7 derniers jours</span></div>
      <div className="chart-area"><div className="chart-y"><span>{money(maxChart, currency)}</span><span>{money(maxChart/2, currency)}</span><span>0</span></div><div className="bars">{chart.map((x: any, i: number) => <div className="bar-col" key={i}><div className="bar-wrap"><div className="bar" style={{ height: Math.max(4, x.value / maxChart * 100) + "%" }} title={money(x.value, currency)} /></div><small>{x.label}</small></div>)}</div></div>
    </section><section className="panel quick-panel"><div className="panel-head"><div><h2>Accès rapide</h2><p>Les actions les plus utiles</p></div><Sparkles size={18}/></div>
      <div className="quick-actions"><button onClick={() => onNavigate("sales")}><span className="quick-icon purple"><ShoppingCart/></span><span><b>Nouvelle vente</b><small>Enregistrer une vente</small></span><ChevronRight/></button><button onClick={() => onNavigate("products")}><span className="quick-icon green"><Package/></span><span><b>Ajouter un produit</b><small>Gérer votre catalogue</small></span><ChevronRight/></button><button onClick={() => onNavigate("customers")}><span className="quick-icon orange"><Users/></span><span><b>Nouveau client</b><small>Enrichir vos contacts</small></span><ChevronRight/></button><button onClick={() => onNavigate("reports")}><span className="quick-icon blue"><BarChart3/></span><span><b>Voir les rapports</b><small>Analyser les résultats</small></span><ChevronRight/></button></div>
    </section></div>
    <div className="dashboard-grid lower-grid"><section className="panel"><div className="panel-head"><div><h2>Ventes récentes</h2><p>Dernières opérations enregistrées</p></div><button className="text-btn" onClick={() => onNavigate("sales")}>Tout voir <ArrowUpRight size={14}/></button></div>
      {sales.slice(0, 5).map((s: Row) => <div className="list-row" key={s.id}><span className="list-avatar"><ReceiptText size={16}/></span><span className="list-main"><b>{s.reference}</b><small>{dateLabel(s.created_at)}</small></span><b className="list-amount">{money(s.total, currency)}</b><span className={"status status-" + s.payment_status}>{statusLabel(s.payment_status)}</span></div>)}
      {sales.length === 0 && <div className="empty compact">Aucune vente enregistrée.</div>}
    </section><section className="panel"><div className="panel-head"><div><h2>Alertes de stock</h2><p>Produits à réapprovisionner</p></div><span className="alert-count">{lowStock.length}</span></div>
      {lowStock.slice(0, 5).map((p: Row) => <div className="list-row" key={p.id}><span className="list-avatar warning"><AlertTriangle size={16}/></span><span className="list-main"><b>{p.name}</b><small>{p.sku || "Sans référence"}</small></span><b className="stock-count">{p.stock_quantity} <small>/ seuil {p.alert_threshold}</small></b></div>)}
      {lowStock.length === 0 && <div className="empty compact">Aucune alerte. Les stocks sont au niveau du seuil.</div>}
    </section></div>
  </>;
}
function Metric({ icon: Icon, label, value, tone, note }: any) { return <div className="metric-card"><div className={"metric-icon " + tone}><Icon size={20}/></div><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small></div>; }

function MarketingPage({currency}:{currency:string}) {
 const [items,setItems]=useState<Row[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [name,setName]=useState(""),[channel,setChannel]=useState("facebook"),[objective,setObjective]=useState("traffic"),[url,setUrl]=useState(""),[source,setSource]=useState("facebook"),[medium,setMedium]=useState("paid_social"),[tag,setTag]=useState(""),[budget,setBudget]=useState("0"),[spend,setSpend]=useState("0"),[impressions,setImpressions]=useState("0"),[clicks,setClicks]=useState("0"),[conversions,setConversions]=useState("0"),[revenue,setRevenue]=useState("0"),[status,setStatus]=useState("draft");
 async function load(){setBusy(true);try{const r=await fetch("/api/marketing-campaigns",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Chargement impossible");setItems(d.data||[]);setError("");}catch(e){setError(e instanceof Error?e.message:"Erreur");}finally{setBusy(false);}}
 useEffect(()=>{load();},[]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");setNotice("");try{const target=new URL(url.trim().match(/^[a-z][a-z0-9+.-]*:\/\//i)?url.trim():"https://"+url.trim());if(source.trim())target.searchParams.set("utm_source",source.trim());if(medium.trim())target.searchParams.set("utm_medium",medium.trim());if(tag.trim())target.searchParams.set("utm_campaign",tag.trim());const r=await fetch("/api/marketing-campaigns",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,channel,objective,destination_url:target.toString(),utm_source:source,utm_medium:medium,utm_campaign:tag,budget:Number(budget),spend:Number(spend),impressions:Number(impressions),clicks:Number(clicks),conversions:Number(conversions),revenue:Number(revenue),status})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Création impossible");setName("");setUrl("");setTag("");setNotice("Campagne créée avec ses paramètres UTM.");await load();}catch(e){setError(e instanceof Error?e.message:"Erreur");}finally{setBusy(false);}}
 async function remove(id:string){if(!confirm("Supprimer cette campagne ?"))return;const r=await fetch("/api/marketing-campaigns?id="+id,{method:"DELETE"});if(!r.ok){setError("Suppression impossible.");return;}setNotice("Campagne supprimée.");await load();}
 const sum=(k:string)=>items.reduce((n,x)=>n+Number(x[k]||0),0),spent=sum("spend"),clk=sum("clicks"),conv=sum("conversions"),rev=sum("revenue"),imp=sum("impressions"),ctr=imp?clk/imp*100:0,roas=spent?rev/spent:0;
 const money=(v:number)=>new Intl.NumberFormat("fr-FR",{style:"currency",currency,maximumFractionDigits:0}).format(v);
 const field=(label:string,value:string,set:(v:string)=>void,type="text")=><label>{label}<input type={type} value={value} onChange={e=>set(e.target.value)} required={["Nom de campagne","URL de destination"].includes(label)}/></label>;
 return <><div className="page-heading"><div><p className="kicker">ACQUISITION & PERFORMANCE</p><h1>Marketing & campagnes</h1><p className="subtle">Centralise tes actions publicitaires, budgets et résultats par canal.</p></div><button className="btn light" onClick={load}><RefreshCw size={15}/> Actualiser</button></div>
 {error&&<div className="error">{error}</div>}{notice&&<div className="success-note">{notice}</div>}
 <div className="metric-grid"><Metric icon={Wallet} label="Dépenses marketing" value={money(spent)} tone="orange" note="Dépenses déclarées"/><Metric icon={MousePointerClick} label="Clics" value={clk.toLocaleString("fr-FR")} tone="purple" note={"CTR "+ctr.toFixed(2)+" %"}/><Metric icon={Target} label="Conversions" value={conv.toLocaleString("fr-FR")} tone="green" note="Conversions déclarées"/><Metric icon={CircleDollarSign} label="ROAS estimé" value={roas.toFixed(2)+"x"} tone="blue" note={"Revenu attribué : "+money(rev)}/></div>
 <div className="panel marketing-form-panel"><div className="panel-head"><div><h2>Créer une campagne</h2><p>Ajoute des paramètres UTM et les indicateurs issus de tes plateformes.</p></div><Megaphone size={20}/></div><form className="marketing-form-grid" onSubmit={create}>
 {field("Nom de campagne",name,setName)}<label>Canal<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="whatsapp">WhatsApp</option><option value="google">Google</option><option value="email">Email</option><option value="other">Autre</option></select></label>
 <label>Objectif<select value={objective} onChange={e=>setObjective(e.target.value)}><option value="traffic">Trafic</option><option value="leads">Prospects</option><option value="sales">Ventes</option><option value="awareness">Notoriété</option></select></label>{field("URL de destination",url,setUrl,"url")}{field("UTM Source",source,setSource)}{field("UTM Medium",medium,setMedium)}{field("UTM Campaign",tag,setTag)}{field("Budget prévu",budget,setBudget,"number")}{field("Dépensé",spend,setSpend,"number")}{field("Impressions",impressions,setImpressions,"number")}{field("Clics",clicks,setClicks,"number")}{field("Conversions",conversions,setConversions,"number")}{field("Revenu attribué",revenue,setRevenue,"number")}
 <label>Statut<select value={status} onChange={e=>setStatus(e.target.value)}><option value="draft">Brouillon</option><option value="active">Active</option><option value="paused">En pause</option><option value="completed">Terminée</option></select></label><div className="marketing-form-actions"><button className="btn primary" disabled={busy}><Plus size={16}/> Enregistrer la campagne</button></div></form><p className="report-note">Les clics, impressions, conversions et revenus sont saisis manuellement pour le moment. Les connexions Meta/Google et le tracking automatique viendront dans une prochaine étape.</p></div>
 <section className="panel"><div className="panel-head"><div><h2>Campagnes enregistrées</h2><p>{items.length} campagne(s) · {imp.toLocaleString("fr-FR")} impressions · CTR {ctr.toFixed(2)} %</p></div></div>{busy&&items.length===0?<p>Chargement…</p>:items.length===0?<div className="empty"><Megaphone size={30}/><b>Aucune campagne</b><p>Crée ta première campagne pour suivre ses résultats.</p></div>:<div className="table-scroll"><table><thead><tr><th>Campagne</th><th>Canal</th><th>Statut</th><th>Dépenses</th><th>Clics</th><th>Conversions</th><th>ROAS</th><th></th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td><b>{x.name}</b><small className="campaign-url">{x.destination_url}</small><small className="campaign-url">Lien suivi : {typeof window !== "undefined" ? window.location.origin : ""}/r/{x.id}</small><button type="button" className="text-btn" onClick={async()=>{try{await navigator.clipboard.writeText(window.location.origin+"/r/"+x.id);setNotice("Lien de suivi copié.");}catch{setError("Copie impossible dans ce navigateur.");}}}>Copier le lien</button></td><td>{x.channel}</td><td>{x.status}</td><td>{money(Number(x.spend))}</td><td>{Number(x.clicks)}</td><td>{Number(x.conversions)}</td><td>{Number(x.spend)>0?(Number(x.revenue)/Number(x.spend)).toFixed(2)+"x":"—"}</td><td><button className="icon-btn danger" onClick={()=>remove(x.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>}</section></>;
}

function Reports({ sales, expenses, products, currency, revenue, costs, chart, maxChart, onExport }: any) {
  const best = [...products].sort((a,b) => Number(b.stock_quantity)-Number(a.stock_quantity)).slice(0,5);
  return <><div className="page-heading"><div><p className="kicker">ANALYSE & PERFORMANCE</p><h1>Rapports</h1><p className="subtle">Une vue synthétique des opérations enregistrées.</p></div><button className="btn primary" onClick={onExport}><Download size={16}/> Exporter les ventes</button></div>
    <div className="metric-grid"><Metric icon={CircleDollarSign} label="Chiffre d'affaires" value={money(revenue,currency)} tone="purple" note="Ventes hors annulations"/><Metric icon={Wallet} label="Dépenses totales" value={money(costs,currency)} tone="orange" note="Dépenses enregistrées"/><Metric icon={ShoppingCart} label="Nombre de ventes" value={sales.length} tone="blue" note="Toutes périodes"/><Metric icon={Package} label="Références produits" value={products.length} tone="green" note="Catalogue produits"/></div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-head"><div><h2>Ventes sur 7 jours</h2><p>Évolution journalière</p></div></div><div className="chart-area"><div className="chart-y"><span>{money(maxChart,currency)}</span><span>{money(maxChart/2,currency)}</span><span>0</span></div><div className="bars">{chart.map((x:any,i:number)=><div className="bar-col" key={i}><div className="bar-wrap"><div className="bar" style={{height:Math.max(4,x.value/maxChart*100)+"%"}}/></div><small>{x.label}</small></div>)}</div></div></section>
    <section className="panel"><div className="panel-head"><div><h2>Résumé financier</h2><p>Sur la base des données disponibles</p></div></div><div className="finance-line"><span>Chiffre d'affaires</span><b>{money(revenue,currency)}</b></div><div className="finance-line"><span>Dépenses</span><b>{money(costs,currency)}</b></div><div className="finance-line total"><span>Solde estimé</span><b>{money(revenue-costs,currency)}</b></div><p className="report-note">Ce résumé n'est pas un état comptable certifié. Il ne prend en compte que les opérations saisies dans l'application.</p></section></div>
    <section className="panel"><div className="panel-head"><div><h2>Catalogue produits</h2><p>État du stock enregistré</p></div></div>{best.length ? best.map((p:Row)=><div className="list-row" key={p.id}><span className="list-avatar"><Package size={16}/></span><span className="list-main"><b>{p.name}</b><small>{p.category || "Sans catégorie"}</small></span><b>{p.stock_quantity} {p.unit || "unités"}</b></div>) : <div className="empty compact">Aucun produit à afficher.</div>}</section>
  </>;
}
function SettingsPage({ profile, currency }: any) {
  return <><div className="page-heading"><div><p className="kicker">ESPACE DE TRAVAIL</p><h1>Paramètres</h1><p className="subtle">Informations de votre compte et de votre entreprise.</p></div></div>
    <div className="settings-grid"><section className="panel"><div className="settings-heading"><span className="quick-icon purple"><Store/></span><div><h2>Entreprise</h2><p>Informations liées à votre espace professionnel.</p></div></div><div className="setting-line"><span>Nom de l'entreprise</span><b>{profile?.tenants?.name || "Non configuré"}</b></div><div className="setting-line"><span>Pays</span><b>{profile?.tenants?.country || "—"}</b></div><div className="setting-line"><span>Devise</span><b>{currency}</b></div></section>
    <section className="panel"><div className="settings-heading"><span className="quick-icon blue"><Users/></span><div><h2>Compte utilisateur</h2><p>Votre profil et vos autorisations.</p></div></div><div className="setting-line"><span>Nom complet</span><b>{profile?.full_name || "—"}</b></div><div className="setting-line"><span>Rôle</span><b>{profile?.role || "—"}</b></div><div className="setting-line"><span>Identifiant entreprise</span><b className="id-value">{profile?.tenant_id || "Non associé"}</b></div></section></div>
    <div className="panel notice-panel"><AlertTriangle size={18}/><div><b>Configuration avancée</b><p>La modification des informations de l'entreprise, la gestion des membres et les intégrations de paiement nécessitent une configuration sécurisée côté serveur. Elles ne sont pas encore activées dans cette version.</p></div></div>
  </>;
}

function AuditPage() {
  const [items,setItems]=useState<Row[]>([]);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  async function load(){setBusy(true);try{const r=await fetch("/api/audit-logs",{cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"Chargement impossible");setItems(j.data||[]);setError("");}catch(e){setError(e instanceof Error?e.message:"Erreur");}finally{setBusy(false);}}
  useEffect(()=>{load();},[]);
  const labels:Record<string,string>={products:"Produit",customers:"Client",suppliers:"Fournisseur",sales:"Vente",expenses:"Dépense",invoices:"Facture",stock_movements:"Mouvement de stock",quotes:"Devis",purchases:"Achat"};
  return <><div className="page-heading"><div><p className="kicker">SÉCURITÉ & TRAÇABILITÉ</p><h1>Journal d’activité</h1><p className="subtle">Historique des créations, modifications et suppressions dans votre entreprise.</p></div><button className="btn light" onClick={load}><RefreshCw size={15}/> Actualiser</button></div>{error&&<div className="error">{error}</div>}<section className="panel"><div className="panel-head"><div><h2>Dernières opérations</h2><p>Les 300 événements les plus récents · lecture seule</p></div></div>{busy?<p className="subtle">Chargement…</p>:items.length===0?<div className="empty"><FileText size={30}/><b>Aucune activité enregistrée</b><p>Les opérations seront consignées après activation de la migration.</p></div>:<div className="table-scroll"><table><thead><tr><th>Action</th><th>Module</th><th>Identifiant</th><th>Utilisateur</th><th>Date</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td><span className={"status "+(x.action==="DELETE"?"status-cancelled":x.action==="INSERT"?"status-paid":"status-sent")}>{x.action==="INSERT"?"Création":x.action==="UPDATE"?"Modification":"Suppression"}</span></td><td>{labels[x.table_name]||x.table_name}</td><td>{String(x.record_id||"—").slice(0,12)}</td><td>{String(x.actor_id||"—").slice(0,12)}</td><td>{new Date(x.created_at).toLocaleString("fr-FR")}</td></tr>)}</tbody></table></div>}</section></>;
}
