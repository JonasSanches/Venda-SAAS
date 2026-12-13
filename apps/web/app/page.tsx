"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { OmegaCredit } from "./omega-credit";
import { ErpSurvey } from "./erp-survey";
import { BrandName } from "./brand-name";
import { GarmentStudio } from "./garment-studio";
import { TransportationRecovery } from "./transportation-recovery";
import { Pizzeria } from "./pizzeria";
import { Customers } from "./customers";
import { EmailMarketing } from "./email-marketing";
import { QrSales } from "./qr-sales";
import { VideoTranscripts } from "./video-transcripts";
import { HelpCenter } from "./help-center";
import { request } from "./api-client";
import { SquareMeterCalculator } from "./square-meter-calculator";
import { OrderAssistant } from "./order-assistant";
import { calculateProductUnits } from "./product-area-calculation";
import styles from "./product-showcase.module.css";
type Product = {
  id: string;
  sku: string;
  barcode?: string;
  name: string;
  imageDataUrl?: string;
  price: number;
  cost?: number;
  ncm?: string;
  active: boolean;
  quantity: number;
  createdAt: string;
};
type Stock = Product & { quantity: number };
type Order = {
  id: string;
  number: number;
  items: Array<{ productId: string; name: string; quantity: number }>;
  paymentMethod: string;
  total: number;
  status: "PAID" | "CANCELLED";
  channel?: "PDV" | "DELIVERY" | "ENTREGA";
  createdAt: string;
  deliveredAt?: string;
};
type Summary = {
  products: number;
  stockUnits: number;
  orders: number;
  revenue: number;
  cashOpen: boolean;
};
type DashboardData = {
  revenueToday: number;
  revenueChange: number;
  realMargin: number;
  marginChange: number;
  cashDivergence: number;
  cashDivergenceCount: number;
  stockRisk: number;
  stockRiskThreshold: number;
  lateDeliveries: number;
  deliveryAlertMinutes: number;
  rejectedInvoices: number;
  revenueTrend: number[];
  marginTrend: number[];
  grossResultTrend?: Array<number | null>;
};
type BranchInfo = { id: string; name: string; state: string };
type SystemTheme = "green" | "blue" | "lilac" | "gray" | "brown" | "white";
const systemThemes: Array<{ id: SystemTheme; name: string; description: string }> = [
  { id: "white", name: "Branco", description: "Aparência clara, com fundo branco." },
  { id: "green", name: "Verde", description: "O visual padrão do Venda+." },
  { id: "blue", name: "Azul", description: "Painel executivo escuro, como a referência." },
  { id: "lilac", name: "Lilás claro", description: "Leve, acolhedor e contemporâneo." },
  { id: "gray", name: "Cinza", description: "Neutro e focado na operação." },
  { id: "brown", name: "Marrom", description: "Quente, sóbrio e elegante." },
];
type Session = {
  accessToken: string;
  user: { name: string; email: string; roles: string[] };
  tenant: {
    tenantId: string;
    name: string;
    logoDataUrl?: string | null;
    status?: string;
    segment?: string;
    expiresAt?: string;
    branch: BranchInfo | null;
    branches?: BranchInfo[];
  };
};
const dateTime = (value?:string) => value ? new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(value)) : "—";

function BarcodeScanner({ onRead, onClose, onUseMobile }: { onRead: (code: string) => void; onClose: () => void; onUseMobile?: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onReadRef = useRef(onRead);
  const [error, setError] = useState("");
  useEffect(() => { onReadRef.current = onRead; }, [onRead]);
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    async function start() {
      try {
        const video = videoRef.current;
        if (!video || !active) return;
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 800 });
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          video,
          (result) => {
            const code = result?.getText().trim();
            if (!active || !code) return;
            active = false;
            navigator.vibrate?.(100);
            controls.stop();
            onReadRef.current(code);
          },
        );
        stop = () => controls.stop();
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "";
        setError(message.includes("Permission") || message.includes("NotAllowed")
          ? "A câmera foi bloqueada. Libere o acesso à câmera nas configurações do navegador e tente novamente."
          : "Não foi possível abrir a câmera. Confirme a permissão e tente novamente.");
      }
    }
    void start();
    return () => {
      active = false;
      stop?.();
      const stream = videoRef.current?.srcObject;
      if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
    };
  }, []);
  return (
    <div className="scanner-backdrop" role="dialog" aria-modal="true" aria-label="Leitor de código de barras">
      <div className="scanner-modal">
        <div className="scanner-heading"><div><small>LEITOR PELA CÂMERA</small><h2>Aponte para o código de barras</h2></div><button type="button" className="secondary" onClick={onClose}>Fechar</button></div>
        <div className="scanner-viewport"><video ref={videoRef} playsInline muted /><i aria-hidden="true" /></div>
        <p>Mantenha o código inteiro dentro do quadro e evite reflexos. A leitura acontece automaticamente.</p>
        {error && <><div className="error">{error}</div>{onUseMobile&&<button type="button" className="scanner-mobile-option" onClick={onUseMobile}>Usar celular com QR Code</button>}</>}
      </div>
    </div>
  );
}
function MobileScannerPair({token,onRead,onClose}:{token:string;onRead:(code:string)=>void;onClose:()=>void}){
  const canvasRef=useRef<HTMLCanvasElement>(null);const [pair,setPair]=useState<{id:string;token:string;expiresAt:string}|null>(null),[error,setError]=useState(""),cursor=useRef(0);
  useEffect(()=>{let active=true;request<{id:string;token:string;expiresAt:string}>("/scanner/sessions",token,{method:"POST",body:"{}"}).then(value=>{if(active)setPair(value)}).catch(cause=>setError((cause as Error).message));return()=>{active=false}},[token]);
  useEffect(()=>{if(!pair||!canvasRef.current)return;const url=`${location.origin}/leitor?pair=${encodeURIComponent(pair.token)}`;void import("qrcode").then(QR=>QR.toCanvas(canvasRef.current!,url,{width:240,margin:1,color:{dark:"#102039",light:"#ffffff"}})).catch(()=>setError("Não foi possível gerar o QR Code."))},[pair]);
  useEffect(()=>{if(!pair)return;let active=true;const poll=async()=>{try{const data=await request<{events:{code:string}[];cursor:number}>(`/scanner/sessions/${pair.id}/events?cursor=${cursor.current}`,token);cursor.current=data.cursor;data.events.forEach(event=>onRead(event.code))}catch(cause){if(active)setError((cause as Error).message)}};void poll();const timer=window.setInterval(()=>void poll(),900);return()=>{active=false;window.clearInterval(timer)}},[pair,token,onRead]);
  return <div className="scanner-backdrop" role="dialog" aria-modal="true" aria-label="Conectar celular como leitor"><div className="scanner-modal mobile-pair-modal"><div className="scanner-heading"><div><small>CELULAR COMO LEITOR</small><h2>Leia o QR Code com o celular</h2></div><button type="button" className="secondary" onClick={onClose}>Fechar</button></div>{pair?<><canvas ref={canvasRef} className="mobile-pair-qr"/><p>Abra a câmera do celular, escaneie este QR Code e use a câmera do celular como pistola. Cada leitura será enviada ao PDV deste computador.</p><small>Conexão temporária até {dateTime(pair.expiresAt)}.</small></>:<p>Gerando conexão segura…</p>}{error&&<div className="error">{error}</div>}</div></div>
}
function MenuIcon({ name }: { name: string }) {
  const common = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "Visão geral") return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
  if (name === "Caixa") return <svg {...common}><path d="M3 7h16a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2V7Z"/><path d="M5 7V5h12v2M16 12h5"/><circle cx="16" cy="12" r=".6" fill="currentColor"/></svg>;
  if (name === "PDV") return <svg {...common}><path d="M3 4h2l2.1 10.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L20 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="17" cy="20" r="1"/></svg>;
  if (name === "Estoque") return <svg {...common}><path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z"/><path d="m4.5 7.5 7.5 4 7.5-4M12 11.5V21"/></svg>;
  if (name === "Produtos") return <svg {...common}><path d="M4 4h7l9 9-7 7-9-9V4Z"/><circle cx="8" cy="8" r="1.3"/></svg>;
  if (name === "Estúdio de moldes") return <svg {...common}><circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="m8.5 8.5 11 7.5M8.5 15.5 20 8"/></svg>;
  if (name === "Transportation Detention Recovery") return <svg {...common}><path d="M3 7h18v11H3z"/><path d="M7 7V4h10v3M7 12h10M8 15h3M14 15h2"/><circle cx="6" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>;
  if (name === "Usuários") return <svg {...common}><circle cx="9" cy="8" r="3"/><path d="M3.5 20c.4-4 2.2-6 5.5-6s5.1 2 5.5 6M16 5.5a3 3 0 0 1 0 5.8M16.5 14c2.5.4 3.8 2.3 4 5"/></svg>;
  if (name === "Filial") return <svg {...common}><path d="M4 21V6l8-3 8 3v15M8 9h2M14 9h2M8 13h2M14 13h2M10 21v-4h4v4"/></svg>;
  if (name === "Ajuda e treinamento") return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.3 2.3 0 1 1 3.5 2c-.9.5-1.3 1-1.3 2"/><path d="M12 17h.01"/></svg>;
  if (name === "Configurações") return <svg {...common}><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A8 8 0 0 0 15 6l-.3-2.6h-4L10.4 6A8 8 0 0 0 9 7.1l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1A8 8 0 0 0 10.4 18l.3 2.6h4L15 18a8 8 0 0 0 1.5-1.1l2.4 1 2-3.4-2-1.5c.1-.3.1-.7.1-1Z"/></svg>;
  return <svg {...common}><path d="M6 3h9l4 4v14H6V3Z"/><path d="M15 3v5h4M9 12h6M9 16h6"/></svg>;
}
export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const sessionToken = useRef<string | null>(null);
  const [summary, setSummary] = useState<Summary>({
    products: 0,
    stockUnits: 0,
    orders: 0,
    revenue: 0,
    cashOpen: false,
  });
  const updateCashStatus = useCallback((cashOpen: boolean) => setSummary(current => current.cashOpen === cashOpen ? current : { ...current, cashOpen }), []);
  const [page, setPage] = useState("Visão geral");
  const [mobileViewport, setMobileViewport] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const dockRef = useRef<HTMLElement>(null);
  const dockToggleRef = useRef<HTMLButtonElement>(null);
  const dockTimer = useRef<number | undefined>(undefined);
  const resetDockTimer = useCallback(() => {
    window.clearTimeout(dockTimer.current);
    dockTimer.current = window.setTimeout(() => {
      if (dockRef.current?.querySelector(":focus-visible")) return;
      setDockOpen(false);
    }, 8000);
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const update = () => setMobileViewport(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => { setDockOpen(false); }, [page]);
  useEffect(() => {
    if (!mobileViewport || !dockOpen) return;
    resetDockTimer();
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!dockRef.current?.contains(target) && !dockToggleRef.current?.contains(target)) setDockOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setDockOpen(false); dockToggleRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { window.clearTimeout(dockTimer.current); document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [mobileViewport, page, dockOpen, resetDockTimer]);
  const [theme, setTheme] = useState<SystemTheme>("blue");
  const [error, setError] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const refresh = useCallback(async (s: Session) => {
    try {
      const canReadProducts = s.user.roles.some((role) =>
        ["ADMIN", "MANAGER", "SELLER", "STOCK", "CASHIER"].includes(role)
      );

      if (canReadProducts) {
        const loaded = await request<Product[]>("/products", s.accessToken);
        if (sessionToken.current !== s.accessToken) return;
        setProducts(loaded);
      } else {
        setProducts([]);
      }

      if (s.tenant.segment !== "QR_SALES") {
        const loaded = await request<Summary>("/sales/summary", s.accessToken);
        if (sessionToken.current !== s.accessToken) return;
        setSummary(loaded);
      }
      setError("");
    } catch (e) {
      if (sessionToken.current === s.accessToken) setError((e as Error).message);
    }
  }, []);
  const [supportView, setSupportView] = useState(false);
  useEffect(() => {
    const preview = sessionStorage.getItem("varejo-preview-session");
    const saved = preview ?? localStorage.getItem("varejo-session");
    if (saved) {
      try { const value = JSON.parse(saved) as Session; sessionToken.current = value.accessToken; setSupportView(Boolean(preview)); setSession(value); } catch {}
    }
  }, []);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "varejo-session" || sessionStorage.getItem("varejo-preview-session")) return;
      let next: Session | null = null;
      try { next = event.newValue ? JSON.parse(event.newValue) as Session : null; } catch {}
      if (sessionToken.current !== (next?.accessToken ?? null)) {
        sessionToken.current = next?.accessToken ?? null;
        setProducts([]);
        setSummary({ products: 0, stockUnits: 0, orders: 0, revenue: 0, cashOpen: false });
        setError("");
        setPage("Visão geral");
      }
      setSession(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (!session) return;
    const savedTheme = localStorage.getItem(`vendamais-theme:${session.tenant.tenantId}`) as SystemTheme | null;
    setTheme(systemThemes.some((item) => item.id === savedTheme) ? savedTheme! : "blue");
  }, [session?.tenant.tenantId]);
  const isPlatformAdmin =
    session?.user.roles.includes("PLATFORM_ADMIN") ?? false;
  useEffect(() => {
    if (isPlatformAdmin) location.replace("/admin");
  }, [isPlatformAdmin]);
  useEffect(() => {
    if (session && !isPlatformAdmin) void refresh(session);
  }, [session, isPlatformAdmin, refresh]);
  useEffect(() => {
    if (session?.tenant.segment === "QR_SALES" && page === "Visão geral") setPage("Menu Digital por QRCode");
  }, [session?.tenant.segment, page]);
  useEffect(() => {
    if (!session?.accessToken || isPlatformAdmin) return;
    let active = true;
    const syncTrial = async () => {
      try {
        const tenant = await request<Session["tenant"]>(
          "/platform/trial",
          session.accessToken,
        );
        if (!active || sessionToken.current !== session.accessToken) return;
        setSession((current) => {
          if (!current || current.accessToken !== session.accessToken) return current;
          const selectedBranch = current.tenant.branch;
          const branch =
            tenant.branches?.find((item) => item.id === selectedBranch?.id) ??
            tenant.branch;
          const next = { ...current, tenant: { ...tenant, branch } };
          (supportView ? sessionStorage : localStorage).setItem(supportView ? "varejo-preview-session" : "varejo-session", JSON.stringify(next));
          return next;
        });
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    };
    void syncTrial();
    const timer = window.setInterval(syncTrial, 60_000);
    window.addEventListener("focus", syncTrial);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", syncTrial);
    };
  }, [session?.accessToken, isPlatformAdmin, supportView]);
  if (!session)
    return (
      <Login
        onLogin={(value) => {
          sessionToken.current = value.accessToken;
          setProducts([]);
          setSummary({ products: 0, stockUnits: 0, orders: 0, revenue: 0, cashOpen: false });
          setError("");
          localStorage.setItem("varejo-session", JSON.stringify(value));
          setSession(value);
        }}
      />
    );
  if (isPlatformAdmin)
    return (
      <div className="login">
        <p>Abrindo o monitor da plataforma...</p>
      </div>
    );
  if (session.user.email.trim().toLowerCase() === "brcolorozanan@gmail.com" && !supportView)
    return <><OrderAssistant token={session.accessToken} userName={session.user.name} userEmail={session.user.email} onChangePassword={()=>setPasswordOpen(true)} companyName={session.tenant.name} logo={session.tenant.logoDataUrl} theme={theme} themeOptions={systemThemes} onThemeChange={value=>{const next=systemThemes.find(option=>option.id===value)?.id;if(next){setTheme(next);localStorage.setItem(`vendamais-theme:${session.tenant.tenantId}`,next)}}} canConfigure={session.user.roles.some(role=>["ADMIN","MANAGER"].includes(role))} canEdit={session.user.roles.some(role=>["ADMIN","MANAGER","STOCK"].includes(role))} onLogout={()=>{sessionToken.current=null;setProducts([]);setSummary({products:0,stockUnits:0,orders:0,revenue:0,cashOpen:false});localStorage.removeItem("varejo-session");setSession(null)}} />{passwordOpen&&<ChangePassword token={session.accessToken} onClose={()=>setPasswordOpen(false)}/>}</>;
  if (!session.tenant.branch)
    return (
      <div className="login">
        <div className="error">
          Nenhuma filial está configurada para esta conta.
        </div>
      </div>
    );
  const updated = () => refresh(session),
    selectBranch = (branch: BranchInfo) => {
      let base = session;
      try {
        base = JSON.parse(
          (supportView ? sessionStorage : localStorage).getItem(supportView ? "varejo-preview-session" : "varejo-session") ?? "",
        ) as Session;
      } catch {}
      const next = { ...base, tenant: { ...base.tenant, branch } };
      (supportView ? sessionStorage : localStorage).setItem(supportView ? "varejo-preview-session" : "varejo-session", JSON.stringify(next));
      setSession(next);
    };
  return (
    <main data-theme={theme} className="mobile-dock-page">
      {supportView && <div style={{position:"fixed",top:0,left:0,right:0,zIndex:50,padding:"7px 16px",background:"#8a6818",color:"#fff",fontSize:12,fontWeight:800,textAlign:"center"}}>Visualização administrativa · somente leitura · sessão expira em 15 minutos</div>}
      <button ref={dockToggleRef} className="mobile-dock-toggle" type="button" aria-controls="main-navigation" aria-expanded={dockOpen} aria-label={dockOpen ? "Ocultar menu" : "Abrir menu"} onClick={()=>setDockOpen(open=>!open)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={dockOpen ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"}/></svg><span>Menu</span>
      </button>
      <aside ref={dockRef} className={`mobile-dock ${dockOpen ? "is-open" : "is-closed"}`} onPointerDown={dockOpen ? resetDockTimer : undefined} onScroll={dockOpen ? resetDockTimer : undefined} onFocus={dockOpen ? resetDockTimer : undefined}>
        <div className="brand">
          {session.tenant.logoDataUrl ? <img className="tenant-logo" src={session.tenant.logoDataUrl} alt={`Logo de ${session.tenant.name}`} /> : <><span>V</span> <BrandName /> <OmegaCredit /></>}
        </div>
        <nav id="main-navigation" aria-label="Navegação principal" inert={mobileViewport && !dockOpen}>
          {pagesFor(session.user.roles, session.tenant.segment).map((name) => (
            <button
              className={page === name ? "active" : ""}
              key={name}
              onClick={() => { setDockOpen(false); setPage(name); }}
            >
              <MenuIcon name={name}/><span>{name === "PDV" ? "Venda / Pedido" : name}</span>
            </button>
          ))}
        </nav>
      </aside>
      <section className="content">
        <header>
          <div>
            {session.tenant.logoDataUrl && <img className="tenant-logo-mobile" src={session.tenant.logoDataUrl} alt={`Logo de ${session.tenant.name}`} />}
            <div className="environment-line">
              <small>AMBIENTE DE DEMONSTRAÇÃO</small>
            </div>
            <h1>{page === "PDV" ? "Venda / Pedido" : page}</h1>
          </div>
          <button className="profile" onClick={()=>setPage("Meu perfil")} aria-label="Abrir meu perfil">
            <span>{session.user.name}</span>
            <small>{summary.cashOpen ? "Caixa aberto" : "Caixa fechado"}</small>
          </button>
        </header>
        {error && <div className="error">{error}</div>}
        {page === "Ajuda e treinamento" ? (
          <HelpCenter segment={session.tenant.segment} embedded />
        ) : page === "Caixa" ? (
          <Cash key={session.tenant.branch?.id ?? "default"} token={session.accessToken} onChange={updated} onCashStatus={updateCashStatus} />
        ) : page === "PDV" ? (
          <Pdv
            token={session.accessToken}
            products={products}
            segment={session.tenant.segment}
            onSale={updated}
          />
        ) : page === "Estoque" ? (
          <Inventory token={session.accessToken} onChange={updated} />
        ) : page === "Produtos" ? (
          <Products
            products={products}
            token={session.accessToken}
            canEdit={!supportView && session.user.roles.some(role=>["ADMIN","MANAGER","STOCK"].includes(role))}
            onCreated={updated}
          />
        ) : page === "Clientes" ? (
          <Customers token={session.accessToken} roles={session.user.roles} />
        ) : page === "E-mail Marketing" ? (
          <EmailMarketing token={session.accessToken} />
        ) : page === "Transcrições de vídeo" ? (
          <VideoTranscripts token={session.accessToken} />
        ) : page === "Calculadora de m²" ? (
          <SquareMeterCalculator products={products} companyName={session.tenant.name} logoDataUrl={session.tenant.logoDataUrl ?? undefined} />
        ) : page === "Menu Digital por QRCode" ? (
          <QrSales token={session.accessToken} />
        ) : page === "Estúdio de moldes" ? (
          <GarmentStudio onSave={async (input) => {
            await request("/products", session.accessToken, { method: "POST", body: JSON.stringify(input) });
            await updated();
          }} />
        ) : page === "Transportation Detention Recovery" ? (
          <TransportationRecovery token={session.accessToken} />
        ) : page === "Pizzaria" ? (
          <Pizzeria token={session.accessToken} roles={session.user.roles} />
        ) : page === "Usuários" ? (
          <Users token={session.accessToken} roles={session.user.roles} />
        ) : page === "Filial" ? (
          <Branch session={session} onSelect={selectBranch} />
        ) : page === "Meu perfil" ? (
          <UserProfile session={session} onLogoSaved={(logoDataUrl)=>{setSession(current=>{if(!current)return current;const next={...current,tenant:{...current.tenant,logoDataUrl}};(supportView?sessionStorage:localStorage).setItem(supportView?"varejo-preview-session":"varejo-session",JSON.stringify(next));return next})}} onSelectBranch={selectBranch} onChangePassword={()=>setPasswordOpen(true)} onLogout={()=>{sessionToken.current=null;setProducts([]);setSummary({products:0,stockUnits:0,orders:0,revenue:0,cashOpen:false});if(supportView){sessionStorage.removeItem("varejo-preview-session");window.close();}else localStorage.removeItem("varejo-session");setSession(null);}} />
        ) : page === "Configurações" && session.tenant.segment === "QR_SALES" ? (
          <QrStorefrontSettings token={session.accessToken} onProfile={()=>setPage("Meu perfil")} />
        ) : page === "Configurações" ? (
          <ThemeSettings
            token={session.accessToken}
            theme={theme}
            onProfile={()=>setPage("Meu perfil")}
            onChange={(next) => {
              setTheme(next);
              localStorage.setItem(`vendamais-theme:${session.tenant.tenantId}`, next);
            }}
          />
        ) : (
          <Overview summary={summary} token={session.accessToken} onNavigate={setPage} page={page} />
        )}
      </section>
      {passwordOpen && (
        <ChangePassword
          token={session.accessToken}
          onClose={() => setPasswordOpen(false)}
        />
      )}
    </main>
  );
}
function ThemeSettings({ token, theme, onChange, onProfile }: { token:string; theme: SystemTheme; onChange: (theme: SystemTheme) => void; onProfile:()=>void }) {
  const [minutes,setMinutes]=useState(45),[message,setMessage]=useState(""),[error,setError]=useState("");
  useEffect(()=>{request<DashboardData>("/sales/dashboard",token).then(data=>setMinutes(data.deliveryAlertMinutes)).catch(cause=>setError((cause as Error).message))},[token]);
  async function saveOperations(event:FormEvent<HTMLFormElement>){event.preventDefault();try{await request("/sales/dashboard/settings",token,{method:"PUT",body:JSON.stringify({deliveryAlertMinutes:minutes})});setMessage("Configuração operacional salva.");setError("")}catch(cause){setError((cause as Error).message);setMessage("")}}
  return <section className="theme-settings">
    <button type="button" className="settings-profile-link" onClick={onProfile}><span><small>CONTA E ACESSO</small><strong>Meu perfil</strong><em>Empresa, filial, senha e sessão</em></span><b>→</b></button>
    <div className="theme-settings-heading"><small>PERSONALIZAÇÃO DO SISTEMA</small><h2>Escolha as cores da sua operação.</h2><p>A aparência é salva apenas para esta empresa e pode ser alterada quando quiser.</p></div>
    <div className="theme-options">{systemThemes.map((option) => <button type="button" key={option.id} className={`theme-option ${theme === option.id ? "selected" : ""}`} onClick={() => onChange(option.id)} aria-pressed={theme === option.id}>
      <i className={`theme-sample ${option.id}`}><span /><b /><em /></i><strong>{option.name}</strong><small>{option.description}</small>{theme === option.id && <mark>Selecionado</mark>}
    </button>)}</div>
    <form className="dashboard-settings" onSubmit={saveOperations}><div><small>ALERTAS OPERACIONAIS</small><h3>Tempo máximo para entrega</h3><p>Pedidos de entrega acima desse tempo aparecem como alerta na página inicial.</p></div><label>Minutos<input type="number" min="5" max="240" step="1" value={minutes} onChange={event=>setMinutes(Number(event.target.value))}/></label><button>Salvar limite</button>{message&&<span className="success">{message}</span>}{error&&<span className="error">{error}</span>}</form>
  </section>;
}
function QrStorefrontSettings({token,onProfile}:{token:string;onProfile:()=>void}){
  const options=[{id:"ACAI",name:"Açaí",note:"Roxo energético, fresco e vibrante"},{id:"SNACKS",name:"Lanches & porções",note:"Laranja quente, fome e agilidade"},{id:"SKATE",name:"Skate",note:"Urbano, escuro e ousado"},{id:"FRUITS",name:"Frutas",note:"Natural, leve e colorido"}] as const;
  const fonts=[{id:"ARIAL",name:"Arial",family:"Arial, sans-serif"},{id:"GEORGIA",name:"Georgia",family:"Georgia, serif"},{id:"VERDANA",name:"Verdana",family:"Verdana, sans-serif"},{id:"TREBUCHET",name:"Trebuchet",family:"'Trebuchet MS', sans-serif"},{id:"PALATINO",name:"Palatino",family:"Palatino, serif"},{id:"COURIER",name:"Courier",family:"'Courier New', monospace"},{id:"IMPACT",name:"Impact",family:"Impact, sans-serif"}] as const;
  type Settings={template:typeof options[number]["id"];font:typeof fonts[number]["id"];fontSize:number;fontColor:string};
  const [settings,setSettings]=useState<Settings>({template:"ACAI",font:"ARIAL",fontSize:16,fontColor:"#172033"}),[message,setMessage]=useState(""),[error,setError]=useState("");
  useEffect(()=>{request<Settings>("/qr-checkout/storefront-settings",token).then(setSettings).catch(cause=>setError((cause as Error).message))},[token]);
  const selectedFont=fonts.find(font=>font.id===settings.font)??fonts[0];
  async function save(){try{await request("/qr-checkout/storefront-settings",token,{method:"POST",body:JSON.stringify(settings)});setMessage("Visual do Menu Digital por QRCode salvo. Todos os QR Codes ativos usarão este modelo.");setError("")}catch(cause){setError((cause as Error).message)}}
  return <section className="qr-storefront-settings"><button type="button" className="settings-profile-link" onClick={onProfile}><span><small>CONTA E ACESSO</small><strong>Meu perfil</strong><em>Empresa, filial, senha e sessão</em></span><b>→</b></button><header><small>MENU DIGITAL POR QRCODE</small><h2>Visual da vitrine</h2><p>Escolha o template e a tipografia que o comprador verá em todos os seus menus ativos.</p></header><div className="storefront-options">{options.map(option=><button type="button" key={option.id} className={`storefront-option ${option.id.toLowerCase()} ${settings.template===option.id?"selected":""}`} onClick={()=>setSettings(current=>({...current,template:option.id}))}><i style={{fontFamily:selectedFont.family,fontSize:settings.fontSize,color:settings.fontColor}}><b>Produto</b><span>R$ 24,90</span><em>Comprar</em></i><strong>{option.name}</strong><small>{option.note}</small></button>)}</div><section className="storefront-typography"><div><small>TIPOGRAFIA</small><h3>Fonte do menu</h3><p>Escolha uma das sete fontes para títulos, produtos e textos do comprador.</p></div><div className="storefront-fonts">{fonts.map(font=><button type="button" key={font.id} className={settings.font===font.id?"selected":""} style={{fontFamily:font.family}} onClick={()=>setSettings(current=>({...current,font:font.id}))}>{font.name}</button>)}</div><label>Tamanho da fonte <strong>{settings.fontSize}px</strong><input type="range" min="14" max="28" value={settings.fontSize} onChange={event=>setSettings(current=>({...current,fontSize:Number(event.target.value)}))}/></label><label>Cor da fonte<input type="color" value={settings.fontColor} onChange={event=>setSettings(current=>({...current,fontColor:event.target.value}))}/><code>{settings.fontColor.toUpperCase()}</code></label></section><button onClick={save}>Salvar visual do menu</button>{message&&<div className="success">{message}</div>}{error&&<div className="error">{error}</div>}</section>
}
async function readImage(file: File): Promise<string> {
  if (!/^(image\/png|image\/jpeg|image\/webp)$/.test(file.type)) throw Error("Escolha uma imagem PNG, JPG ou WebP.");
  if (file.size > 500 * 1024) throw Error("A imagem deve ter no máximo 500 KB.");
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error("Não foi possível ler a imagem."));reader.onload=()=>resolve(String(reader.result));reader.readAsDataURL(file)});
}
function LogoEditor({session,onSaved}:{session:Session;onSaved:(logo:string|null)=>void}) {
  const [file,setFile]=useState<File|null>(null),[status,setStatus]=useState(""),[saving,setSaving]=useState(false);
  async function save(logoDataUrl:string|null){setSaving(true);setStatus("");try{await request("/platform/trial/logo",session.accessToken,{method:"PUT",body:JSON.stringify({logoDataUrl})});onSaved(logoDataUrl);setFile(null);setStatus("Logo atualizada.")}catch(e){setStatus((e as Error).message)}finally{setSaving(false)}}
  return <article className="image-editor"><small>LOGO DA EMPRESA</small>{session.tenant.logoDataUrl&&<img className="image-editor-preview" src={session.tenant.logoDataUrl} alt="Logo atual"/>}<label>Escolha uma imagem<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><small>PNG, JPG ou WebP; até 500 KB.</small><button type="button" disabled={!file||saving} onClick={async()=>{try{if(file)await save(await readImage(file))}catch(e){setStatus((e as Error).message)}}}>Salvar logo</button>{session.tenant.logoDataUrl&&<button type="button" className="secondary" disabled={saving} onClick={()=>void save(null)}>Remover logo</button>}{status&&<p role="status">{status}</p>}</article>;
}
function UserProfile({session,onLogoSaved,onSelectBranch,onChangePassword,onLogout}:{session:Session;onLogoSaved:(logo:string|null)=>void;onSelectBranch:(branch:BranchInfo)=>void;onChangePassword:()=>void;onLogout:()=>void}){
  const role=session.user.roles.includes("ADMIN")?"Administrador":session.user.roles.includes("MANAGER")?"Gerente":"Vendedor";
  const branches=session.tenant.branches??[session.tenant.branch!];
  return <section className="user-profile-page"><header><small>CONTA CONECTADA</small><h2>Meu perfil</h2><p>Gerencie sua sessão, empresa e acesso em um só lugar.</p></header><article className="user-profile-card"><div className="profile-avatar">{session.user.name.trim().slice(0,1).toUpperCase()}</div><div><small>USUÁRIO CONECTADO</small><h3>{session.user.name}</h3><p>{session.user.email}</p><mark>{role}</mark></div></article><div className="profile-settings-grid">{session.user.roles.includes("ADMIN")&&!session.user.roles.includes("SUPPORT_READONLY")&&<LogoEditor session={session} onSaved={onLogoSaved}/>}<article><small>EMPRESA ATUAL</small><strong>{session.tenant.name}</strong><p>Conta ativa para esta operação.</p></article><article><small>FILIAL DE TRABALHO</small><label>Escolha a filial<select value={session.tenant.branch?.id} onChange={event=>{const branch=branches.find(item=>item.id===event.target.value);if(branch)onSelectBranch(branch)}}>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name} · {branch.state}</option>)}</select></label></article><article><small>SEGURANÇA</small><strong>Senha de acesso</strong><p>Altere sua senha sempre que necessário.</p><button type="button" className="secondary" onClick={onChangePassword}>Alterar minha senha</button></article><article className="profile-session"><small>SESSÃO</small><strong>Sair do sistema</strong><p>Encerra o acesso neste dispositivo.</p><button type="button" className="danger" onClick={onLogout}>Sair</button></article></div></section>
}
function ChangePassword({
  token,
  onClose,
}: {
  token: string;
  onClose: () => void;
}) {
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      currentPassword = String(form.get("currentPassword") ?? ""),
      newPassword = String(form.get("newPassword") ?? ""),
      confirmation = String(form.get("confirmation") ?? "");
    if (newPassword !== confirmation) {
      setError("A confirmação não corresponde à nova senha");
      return;
    }
    setLoading(true);
    try {
      await request("/auth/password", token, {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      alert("Senha alterada com sucesso.");
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Alterar minha senha"
    >
      <form className="password-modal" onSubmit={submit}>
        <div className="modal-title">
          <div>
            <small>SEGURANÇA DA CONTA</small>
            <h2>Alterar minha senha</h2>
          </div>
          <button type="button" className="secondary" onClick={onClose}>
            Fechar
          </button>
        </div>
        {error && <div className="error">{error}</div>}
        <label>
          Senha atual
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            minLength={8}
            required
          />
        </label>
        <label>
          Nova senha
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
          <small>Utilize pelo menos 12 caracteres.</small>
        </label>
        <label>
          Confirmar nova senha
          <input
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
        <button disabled={loading}>
          {loading ? "Alterando..." : "Salvar nova senha"}
        </button>
      </form>
    </div>
  );
}
function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [zoomedPreview, setZoomedPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!zoomedPreview) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setZoomedPreview(null);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", close); };
  }, [zoomedPreview]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      onLogin(
        await request<Session>("/auth/login", undefined, {
          method: "POST",
          body: JSON.stringify({
            access: form.get("access"),
            password: form.get("password"),
          }),
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="public-home">
      <header className="public-header">
        <div className="public-brand">
          <a className="public-logo" href="/">
            <span>V</span>
            <BrandName />
          </a>
          <OmegaCredit />
        </div>
        <nav aria-label="Navegação principal">
          <a href="#recursos">Recursos</a>
          <a href="#segmentos">Para quem é</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#suporte">Suporte 24h</a>
          <a href="/biblioteca">Livros digitais</a>
          <a href="/cadastro">Cadastro grátis</a>
          <a className="header-login" href="#entrar">
            Entrar
          </a>
        </nav>
      </header>
      <div className="login login-commercial">
        <section className="login-offer">
          <div className="brand dark">
            <span>V</span> <BrandName /> <OmegaCredit />
          </div>
        <small>VENDA+ • CONTROLE MAIS • DECIDA MELHOR</small>
          <h1>Seu negócio vendendo rápido, com caixa e estoque sob controle.</h1>
          <p>
            Um sistema simples para registrar vendas, acompanhar o que entra e
            sai e enxergar os números da operação em um só lugar.
          </p>
          <ul id="beneficios">
            <li><strong>Venda sem complicação:</strong> PDV direto e rápido</li>
            <li><strong>Evite surpresas:</strong> estoque baixado a cada venda</li>
            <li><strong>Feche com segurança:</strong> entradas e retiradas no caixa</li>
            <li><strong>Gerencie de qualquer lugar:</strong> computador ou celular</li>
          </ul>
          <div className="free-trial-call">
            <strong>Comece gratuitamente</strong>
            <span>
              Cadastre sua empresa e comece a organizar sua operação, sem cobrança.
            </span>
            <a href="/cadastro">Criar meu cadastro</a>
          </div>
          <div className="support-call" id="suporte">
            <span>24h</span>
            <div>
              <strong>Suporte quando você precisar</strong>
              <p>
                Atendimento contínuo para orientar sua equipe e acompanhar
                situações importantes da operação.
              </p>
              <a href="https://wa.me/5511978436640?text=Ol%C3%A1%2C%20quero%20saber%20mais%20sobre%20o%20Venda%2B." target="_blank" rel="noopener noreferrer">WhatsApp: +55 11 97843-6640</a>
            </div>
          </div>
        </section>
        <form id="entrar" onSubmit={submit}>
          <div className="brand dark">
            <span>V</span> <BrandName /> <OmegaCredit />
          </div>
          <h1>Entre na sua conta</h1>
          <p>Acesse a operação da sua empresa.</p>
          {error && <div className="error">{error}</div>}
          <label>
            E-mail ou nome de acesso
            <input
              name="access"
              type="text"
              autoComplete="username"
              placeholder="seu@email.com ou seu acesso"
              required
            />
          </label>
          <label>
            Senha
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Sua senha"
              required
            />
          </label>
          <button disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </button>
          <small>
            Ainda não tem acesso?{" "}
            <a href="/cadastro">Crie seu cadastro gratuito.</a>
          </small>
        </form>
      </div>
      <section className="trust-strip" aria-label="Principais vantagens">
        <span><b>Cadastro gratuito</b> para começar</span>
        <span><b>Dados separados</b> por empresa</span>
        <span><b>Suporte 24h</b> para sua operação</span>
        <span><b>Acesso responsivo</b> no celular e computador</span>
      </section>
      <section className="fiscal-integration" aria-labelledby="fiscal-integration-title">
        <div className="fiscal-stamps" aria-label="Documentos fiscais eletrônicos suportados">
          <span aria-label="NF-e"><b><i>NF</i><em>e</em></b><small>PRODUTOS</small></span>
          <i>+</i>
          <span aria-label="NFS-e"><b><i>NFS</i><em>e</em></b><small>SERVIÇOS</small></span>
        </div>
        <div>
          <small>FISCAL · IMPLANTAÇÃO COMERCIAL</small>
          <h2 id="fiscal-integration-title">Notas fiscais de produto e serviço na operação da sua empresa.</h2>
          <p>Na implantação, configuramos o fluxo fiscal contratado para conectar vendas, cadastros e documentos à realidade da sua empresa, incluindo as integrações necessárias para NF-e e NFS-e.</p>
        </div>
        <ul>
          <li><b>NF-e</b><span>Documentos de produto no fluxo da operação</span></li>
          <li><b>NFS-e</b><span>Serviços e regras municipais configurados</span></li>
          <li><b>Implantação</b><span>Integrações definidas conforme o projeto</span></li>
        </ul>
      </section>
      <section className="transportation-callout" aria-labelledby="transportation-callout-title">
        <div className="transportation-callout-copy">
          <small>TRANSPORTADORAS · ESTADIA NO BRASIL</small>
          <h2 id="transportation-callout-title">Estadia: transforme a espera comprovada em uma cobrança organizada.</h2>
          <p>No Brasil, registre chegada, liberação, capacidade do veículo e documentos da viagem. O fluxo considera a franquia de 5 horas prevista no art. 11 da Lei nº 11.442/2007 e guarda as evidências para a cobrança.</p>
          <a href="/estadia">Conhecer o módulo de Estadia <span>→</span></a>
          <em>Fluxo operacional e documental. A aplicação da regra depende do contrato e das condições da operação.</em>
        </div>
        <figure className="transportation-system-shot real-transport-shot" aria-label="Tela do módulo de estadia do Venda+">
          <div className="transport-screen">
            <header><span>V</span><b>Venda+ <small>Logística</small></b><em>Estadia · Viagem 0381</em></header>
            <div className="transport-screen-body">
              <aside><b>Visão geral</b><span>Viagens</span><span className="active">Estadia</span><span>Documentos</span></aside>
              <main>
                <div className="transport-screen-heading"><div><small>ACOMPANHAMENTO DE ESTADIA</small><strong>Chegada confirmada</strong><span>Transportadora Horizonte · placa ABC-1D23</span></div><b>Em franquia</b></div>
                <div className="transport-screen-metrics"><span><small>CHEGADA</small><b>08:42</b></span><span><small>FRANQUIA LEGAL</small><b>5h 00min</b></span><span><small>LIBERAÇÃO</small><b>13:42</b></span></div>
                <div className="transport-screen-timeline"><span><i></i><b>Chegada registrada</b><small>08:42</small></span><span><i></i><b>Documentos anexados</b><small>08:51</small></span><span><i></i><b>Aguardando liberação</b><small>agora</small></span></div>
              </main>
            </div>
          </div>
          <figcaption>Tela do módulo de logística e estadia</figcaption>
        </figure>
      </section>
      <section className={`product-showcase ${styles.previewUpgrade}`} aria-labelledby="product-showcase-title">
        <div className="showcase-heading">
          <small>TELAS DO VENDA+ · OPERAÇÃO COMPLETA</small>
          <h2 id="product-showcase-title">Uma operação integrada, configurada para a sua empresa.</h2>
          <p>O Venda+ centraliza atendimento, PDV, caixa, estoque, entregas, indicadores e fiscal em uma única operação. Cada implantação é modelada pela nossa equipe para os processos, produtos e filiais do cliente.</p>
          <div className="showcase-principles"><span><b>PDV, caixa e estoque conectados</b><small>vendas, pagamentos e movimentações trabalham no mesmo fluxo operacional.</small></span><span><b>Painel por filial</b><small>receita, margem, caixa, estoque e entregas reunidos na visão de cada unidade.</small></span><span><b>Fiscal configurado no projeto</b><small>documentos e integrações definidos conforme a operação e a contratação.</small></span></div>
        </div>
        {zoomedPreview && <button className="preview-backdrop" aria-label="Fechar visualização ampliada" onClick={() => setZoomedPreview(null)} />}
        <div className="showcase-grid operational-showcase-grid">
          <article className={zoomedPreview === "daily" ? "preview-zoomed" : undefined}>
            <div className="app-preview sales-report-preview" role="button" tabIndex={0} onClick={() => setZoomedPreview("daily")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("daily")} aria-label="Ampliar prévia do painel operacional por filial">
              <span className="preview-zoom-trigger" aria-hidden="true">↗ <span>Ver detalhes</span></span>
              <div className="preview-top"><i></i><i></i><i></i><span>Visão geral · Filial Centro</span></div>
              <div className="report-screen"><header><span><small>RECEITA HOJE</small><b>R$ 3.460,00</b></span><span><small>MARGEM REAL</small><b>38,4%</b></span></header><div className="report-bars daily-bars"><span><i></i><small>Seg</small></span><span><i></i><small>Ter</small></span><span><i></i><small>Qua</small></span><span><i></i><small>Qui</small></span><span><i></i><small>Sex</small></span><span><i></i><small>Sáb</small></span><span><i></i><small>Hoje</small></span></div><footer><b>Receita dos últimos 7 dias</b><span>Indicadores da filial</span></footer></div>
            </div>
            <div className="showcase-copy"><span>01 · VISÃO GERAL</span><h3>Leia a situação da sua filial em uma tela</h3><p>O painel reúne receita do dia, margem real, divergências no caixa, produtos com risco de ruptura e entregas acima do tempo configurado.</p><ul className="restaurant-details"><li><b>Receita:</b> vendas pagas no período</li><li><b>Margem:</b> calculada com o custo cadastrado</li><li><b>Alertas:</b> caixa, estoque e entregas</li></ul></div>
            {zoomedPreview === "daily" && <button className="preview-close" onClick={() => setZoomedPreview(null)} aria-label="Fechar">×</button>}
          </article>
          <article className={zoomedPreview === "weekly" ? "preview-zoomed" : undefined}>
            <div className="app-preview stock-preview" role="button" tabIndex={0} onClick={() => setZoomedPreview("weekly")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("weekly")} aria-label="Ampliar prévia do PDV do Venda+">
              <span className="preview-zoom-trigger" aria-hidden="true">↗ <span>Ver detalhes</span></span>
              <div className="preview-top"><i></i><i></i><i></i><span>PDV · Nova venda</span></div>
              <div className="stock-screen"><small>VENDA ATUAL</small><h4>Itens do carrinho</h4><div><span><b>Produto</b><b>Qtd.</b><b>Total</b></span><span><i>Produto cadastrado</i><b>2</b><em>R$ 24,00</em></span><span><i>Produto cadastrado</i><b>1</b><em>R$ 12,00</em></span><span><i>Pagamento: Pix</i><b></b><em>R$ 36,00</em></span></div></div>
            </div>
            <div className="showcase-copy"><span>02 · PDV</span><h3>Registre a venda sem perder o controle</h3><p>Selecione produtos, confira o saldo, escolha Pix, dinheiro, crédito ou débito e conclua a venda. O sistema registra o pedido, o pagamento e a baixa do estoque.</p><ul className="restaurant-details"><li><b>Produtos:</b> busca e leitura de código</li><li><b>Pagamento:</b> formas registradas na venda</li><li><b>Entrega:</b> balcão ou entrega</li></ul></div>
            {zoomedPreview === "weekly" && <button className="preview-close" onClick={() => setZoomedPreview(null)} aria-label="Fechar">×</button>}
          </article>
          <article className={zoomedPreview === "stock" ? "preview-zoomed" : undefined}>
            <div className="app-preview stock-preview" role="button" tabIndex={0} onClick={() => setZoomedPreview("stock")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("stock")} aria-label="Ampliar exemplo da tela de controle de estoque">
              <span className="preview-zoom-trigger" aria-hidden="true">↗ <span>Ver detalhes</span></span>
              <div className="preview-top"><i></i><i></i><i></i><span>Estoque</span></div>
              <div className="stock-screen"><small>CONTROLE DE ESTOQUE</small><h4>Saldos e movimentações</h4><div><span><b>Produto</b><b>Saldo</b><b>Situação</b></span><span><i>Original 350ml</i><b>100</b><em>Disponível</em></span><span><i>Heineken 350ml</i><b>18</b><em>Atenção</em></span><span><i>Água 500ml</i><b>64</b><em>Disponível</em></span></div></div>
            </div>
            <div className="showcase-copy"><span>03 · ESTOQUE</span><h3>Veja saldo e histórico de cada produto</h3><p>Consulte a quantidade disponível por filial, registre ajustes e acompanhe os movimentos criados por venda, cancelamento e conferência de estoque.</p><ul className="restaurant-details"><li><b>Saldo:</b> calculado pelos movimentos</li><li><b>Ajustes:</b> impedem saldo negativo</li><li><b>Histórico:</b> entradas, vendas e reversões</li></ul></div>
            {zoomedPreview === "stock" && <button className="preview-close" onClick={() => setZoomedPreview(null)} aria-label="Fechar">×</button>}
          </article>
          <article className={zoomedPreview === "delivery" ? "preview-zoomed" : undefined}>
            <div className="app-preview delivery-preview" role="button" tabIndex={0} onClick={() => setZoomedPreview("delivery")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("delivery")} aria-label="Ampliar prévia de acompanhamento de entregas">
              <span className="preview-zoom-trigger" aria-hidden="true">↗ <span>Ver detalhes</span></span>
              <div className="preview-top"><i></i><i></i><i></i><span>Entregas · Hoje</span></div>
              <div className="delivery-screen"><header><span><small>ENTREGAS HOJE</small><b>3 pedidos</b></span><span><small>CONCLUÍDAS</small><b>1</b></span><span><small>EM ANDAMENTO</small><b>2</b></span><span><small>ALERTA</small><b>1</b></span></header><div><span><b>Pedido #1048</b><small>Venda de entrega · há 18 min</small><em className="route">Em andamento</em></span><span><b>Pedido #1049</b><small>Venda de entrega · há 51 min</small><em>Atenção</em></span><span><b>Pedido #1047</b><small>Entrega registrada · 18:12</small><em className="done">Concluída</em></span></div><footer>Tempo acompanhado no painel da filial</footer></div>
            </div>
            <div className="showcase-copy"><span>04 · ENTREGAS</span><h3>Acompanhe o que ainda precisa ser concluído</h3><p>Ao registrar a venda como entrega, o pedido aparece no histórico. A equipe marca a conclusão e o painel alerta quando o tempo ultrapassa o limite configurado pela empresa.</p><ul className="restaurant-details"><li><b>Status:</b> em andamento ou concluída</li><li><b>Alerta:</b> limite de tempo configurável</li><li><b>Histórico:</b> horário da venda e da entrega</li></ul></div>
            {zoomedPreview === "delivery" && <button className="preview-close" onClick={() => setZoomedPreview(null)} aria-label="Fechar">×</button>}
          </article>
        </div>
        <small className="showcase-data-note">Prévia dos campos e ações disponíveis no Venda+. Valores e produtos são demonstrativos; dados reais ficam isolados por empresa e filial.</small>
        <div className="showcase-cta"><div><strong>Não é apenas um sistema. É uma visão mais clara da sua empresa.</strong><span>Cadastre sua empresa e comece com seus próprios produtos, equipe e rotina.</span></div><a href="/cadastro">Criar cadastro gratuito</a></div>
      </section>
      <section className="segment-section" id="segmentos" aria-labelledby="segment-title">
        <div className="section-heading"><small>ESPECIALISTAS EM OPERAÇÕES DE NEGÓCIOS</small><h2 id="segment-title">Uma solução completa, customizada para o que a sua operação exige.</h2><p>Somos especialistas nos segmentos abaixo. Entregamos uma única plataforma para vendas, serviços, produtos, estoque, caixa, equipe e filiais, modelada para a realidade da sua empresa e apoiada em boas práticas comprovadas e continuamente atualizadas.</p></div>
        <div className="segment-grid"><article><span>01</span><h3>Restaurantes</h3><p>Registre pedidos e acompanhe vendas, produtos e movimentações do dia.</p></article><article><span>02</span><h3>Pizzarias</h3><p>Monte o cardápio por tamanhos, sabores, massas, bordas e adicionais, com regras próprias de preço.</p></article><article><span>03</span><h3>Adegas</h3><p>Controle variedade, quantidade, preços e acesso da equipe em uma única tela.</p></article><article><span>04</span><h3>Lojas</h3><p>Centralize catálogo, caixa, filiais e indicadores para decidir com mais clareza.</p></article><article><span>05</span><h3>Advogados e contratos</h3><p>Organize serviços, responsáveis, recebimentos e acessos conforme o fluxo do escritório.</p></article><article><span>06</span><h3>Consultórios</h3><p>Acompanhe serviços, recebimentos, equipe e unidades em um ambiente centralizado.</p></article><article><span>07</span><h3>Materiais para construção</h3><p>Controle um catálogo amplo, movimentações de estoque, caixa e diferentes usuários.</p></article><article><span>08</span><h3>Locadoras de veículos</h3><p>Adapte cadastros, cobranças, responsáveis e filiais ao processo da sua operação.</p></article><article><span>09</span><h3>Estamparias e personalizados</h3><p>Crie peças, aplique artes, organize pedidos e acompanhe produção, prazos e entregas em um único fluxo.</p></article><article><span>10</span><h3>Imobiliárias e corretores</h3><p>Centralize imóveis, empreendimentos, clientes, corretores, visitas e propostas para acompanhar cada oportunidade até o fechamento.</p></article><article><span>11</span><h3>Transportadoras</h3><p>Controle operações, documentos e cobranças de estadia no Brasil, com fluxo de evidências por viagem.</p></article></div>
      </section>
      <section className="value-section" id="recursos" aria-labelledby="valor-venda-mais">
        <div className="value-intro"><small>CONTROLE QUE GERA VALOR</small><h2 id="valor-venda-mais">Transforme cada venda em informação para decidir melhor.</h2><p>O Venda+ reúne a operação em painéis simples: o caixa registra, o estoque acompanha, a gestão compara e você controla acessos, filiais e resultados de onde estiver.</p></div>
        <div className="value-numbers"><article><strong>R$ 105 mil</strong><span>em vendas acompanhadas por mês</span><p>Exemplo: 100 vendas por dia, com ticket médio de R$ 35, durante 30 dias.</p></article><article><strong>R$ 2,1 mil</strong><span>de valor potencialmente preservado</span><p>Simulação ilustrativa de uma redução de 2% em perdas sobre R$ 105 mil.</p></article><article><strong>7,5 horas</strong><span>liberadas no fechamento mensal</span><p>Exemplo de economia de 15 minutos por dia com caixa e indicadores organizados.</p></article></div>
        <small className="simulation-note">Os números são exemplos ilustrativos e não representam garantia de faturamento ou economia.</small>
        <div className="feature-panels">
          <article role="button" tabIndex={0} data-feature-preview="feature-sale" className={zoomedPreview === "feature-sale" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-sale")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-sale")}><div className="feature-shot sale-shot"><header><i></i><i></i><i></i><small>PDV · Nova venda</small></header><div><section><span>Original 350ml</span><span>Heineken 350ml</span><span>Água 500ml</span></section><aside><small>VENDA ATUAL</small><p>3 produtos</p><strong>R$ 26,00</strong><em>Finalizar venda</em></aside></div></div><b>01</b><h3>Venda e recebimento</h3><p>PDV ágil, carrinho, formas de pagamento, histórico e baixa automática do estoque.</p></article>
          <article role="button" tabIndex={0} className={zoomedPreview === "feature-panel" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-panel")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-panel")}><div className="feature-shot panel-shot"><header><i></i><i></i><i></i><small>Visão geral</small></header><div className="shot-metrics"><span><small>Faturamento</small><strong>R$ 28.450</strong></span><span><small>Vendas</small><strong>814</strong></span><span><small>Estoque</small><strong>2.397</strong></span></div><div className="shot-bars"><i></i><i></i><i></i><i></i><i></i><i></i></div></div><b>02</b><h3>Gestão por painéis</h3><p>Faturamento, quantidade de vendas, produtos e estoque reunidos para leitura rápida.</p></article>
          <article role="button" tabIndex={0} className={zoomedPreview === "feature-operation" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-operation")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-operation")}><div className="feature-shot operation-shot"><header><i></i><i></i><i></i><small>Caixa e operação</small></header><div><span><small>08:00</small><b>Abertura do caixa</b><em>+ R$ 200</em></span><span><small>10:42</small><b>Venda #184</b><em>+ R$ 86</em></span><span><small>13:15</small><b>Retirada registrada</b><em className="negative">− R$ 50</em></span></div></div><b>03</b><h3>Controle operacional</h3><p>Caixa, entradas, retiradas, ajustes, filiais e perfis de acesso separados por responsabilidade.</p></article>
          <article role="button" tabIndex={0} className={zoomedPreview === "feature-access" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-access")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-access")}><div className="feature-shot access-shot"><header><i></i><i></i><i></i><small>Usuários e permissões</small></header><div><span><i>CG</i><b>Carlos Gomes<small>Administrador</small></b><em>Ativo</em></span><span><i>AM</i><b>Ana Martins<small>Gerente</small></b><em>Ativo</em></span><span><i>JS</i><b>João Silva<small>Caixa</small></b><em>Ativo</em></span></div></div><b>04</b><h3>Acesso seguro</h3><p>Contas individuais, permissões por função, bloqueio administrativo e histórico de alterações.</p></article>
          <article role="button" tabIndex={0} className={zoomedPreview === "feature-support" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-support")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-support")}><div className="feature-shot support-shot"><header><i></i><i></i><i></i><small>Suporte Venda+ · online</small></header><div><p>Olá! Como podemos ajudar sua operação?</p><p>Preciso conferir o fechamento do caixa.</p><p>Vamos verificar juntos. Envie o número do caixa.</p></div><footer><span>Digite sua dúvida...</span><b>➜</b></footer></div><b>05</b><h3>Suporte 24 horas</h3><p>Acompanhamento contínuo para dúvidas e situações importantes da operação.</p></article>
          <article role="button" tabIndex={0} className={zoomedPreview === "feature-responsive" ? "feature-panel-zoomed" : undefined} onClick={() => setZoomedPreview("feature-responsive")} onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && setZoomedPreview("feature-responsive")}><div className="feature-shot responsive-shot"><header><i></i><i></i><i></i><small>Venda+ responsivo</small></header><div><section><small>Faturamento</small><b>R$ 28.450</b><span></span><span></span><span></span></section><aside><small>Vendas</small><b>814</b><i></i><i></i><i></i></aside></div></div><b>06</b><h3>Em qualquer tela</h3><p>Use pelo computador, tablet ou celular, mantendo as informações centralizadas.</p></article>
        </div>
        {zoomedPreview?.startsWith("feature-") && <button className="preview-close feature-close" onClick={(event) => { event.stopPropagation(); setZoomedPreview(null); }} aria-label="Fechar">×</button>}
      </section>
      <section className="operation-section" id="como-funciona" aria-labelledby="operation-title">
        <div className="section-heading"><small>DA VENDA À DECISÃO</small><h2 id="operation-title">Tudo conectado para você trabalhar com menos retrabalho.</h2></div>
        <div className="operation-flow"><article><b>1</b><div><h3>Registre a venda</h3><p>O operador seleciona os produtos e a forma de pagamento no PDV.</p></div></article><i>→</i><article><b>2</b><div><h3>Atualize o estoque</h3><p>Os itens vendidos são baixados automaticamente, sem lançar duas vezes.</p></div></article><i>→</i><article><b>3</b><div><h3>Acompanhe o caixa</h3><p>Abertura, vendas, suprimentos e retiradas ficam reunidos para conferência.</p></div></article><i>→</i><article><b>4</b><div><h3>Decida pelos números</h3><p>O painel apresenta faturamento, vendas, produtos e unidades disponíveis.</p></div></article></div>
      </section>
      <section className="control-highlight">
        <div><small>CONTROLE SEM PRENDER VOCÊ AO BALCÃO</small><h2>Veja sua operação de onde estiver.</h2><p>Separe usuários por função, administre filiais e consulte os principais indicadores em uma interface preparada para computador, tablet e celular.</p><ul><li>Administrador, gerente, caixa e estoque com acessos próprios</li><li>Dados e configurações isolados para cada empresa</li><li>Histórico de alterações administrativas</li><li>Monitoramento e suporte 24 horas</li></ul></div>
        <aside><span>PAINEL EM TEMPO REAL</span><strong>Vendas + Estoque + Caixa</strong><p>Uma visão centralizada reduz conferências manuais e ajuda a identificar diferenças antes que elas cresçam.</p><a href="/cadastro">Criar cadastro gratuito</a></aside>
      </section>
      <ErpSurvey />
      <section className="public-faq" aria-labelledby="faq-title">
        <div className="section-heading"><small>PERGUNTAS FREQUENTES</small><h2 id="faq-title">Comece com tranquilidade.</h2></div>
        <div><details open><summary>Preciso instalar alguma coisa?</summary><p>Não. O Venda+ funciona pelo navegador no computador, tablet ou celular.</p></details><details><summary>O cadastro é gratuito?</summary><p>Sim. Nesta fase inicial, basta cadastrar sua empresa para começar a usar o sistema.</p></details><details><summary>Meus dados ficam misturados com os de outra empresa?</summary><p>Não. Cada empresa possui ambiente, usuários, dados e configurações independentes.</p></details><details><summary>Consigo controlar quem acessa o sistema?</summary><p>Sim. Você cria usuários e define funções como administrador, gerente, caixa ou estoque.</p></details></div>
      </section>
      <section className="final-cta"><small>PRONTO PARA ORGANIZAR SUA OPERAÇÃO?</small><h2>Cadastre sua empresa gratuitamente.</h2><p>Comece a usar o Venda+ com sua empresa, equipe e rotina.</p><a href="/cadastro">Criar cadastro gratuito</a><span>Sem cobrança nesta fase inicial.</span></section>
      <footer className="public-footer">
        <div>
          <strong>
            <BrandName /> <OmegaCredit />
          </strong>
          <p>Sistema de vendas e gestão de estoque para restaurantes, bares, adegas e lojas.</p>
        </div>
        <div>
          <strong>Recursos</strong>
          <a href="#recursos">PDV e estoque</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="/cadastro">Cadastro grátis</a>
          <a href="/biblioteca">Biblioteca digital</a>
        </div>
        <div>
          <strong>Atendimento</strong>
          <a href="#suporte">Suporte 24 horas</a>
          <a href="https://wa.me/5511978436640?text=Ol%C3%A1%2C%20quero%20saber%20mais%20sobre%20o%20Venda%2B." target="_blank" rel="noopener noreferrer">WhatsApp: +55 11 97843-6640</a>
          <span>Ambiente seguro e monitorado</span>
          <a href="/privacidade">Privacidade e dados de acesso</a>
        </div>
        <small className="footer-legal">CNPJ 66.223.973/0001-06</small>
      </footer>
    </div>
  );
}
function Overview({
  summary,
  token,
  onNavigate,
  page,
}: {
  summary: Summary;
  token: string;
  onNavigate: (p: string) => void;
  page: string;
}) {
  const [dashboard,setDashboard]=useState<DashboardData|null>(null),[dashboardError,setDashboardError]=useState("");
  useEffect(()=>{
    if(page!=="Visão geral")return;
    let active=true;
    request<DashboardData>("/sales/dashboard",token).then(data=>{if(active){setDashboard(data);setDashboardError("")}}).catch(cause=>{if(active)setDashboardError((cause as Error).message)});
    return()=>{active=false};
  },[page,token,summary.orders,summary.revenue,summary.stockUnits]);
  if (page === "Fiscal") return <CommercialFiscal />;
  if (page !== "Visão geral")
    return (
      <div className="empty">
        <h2>{page}</h2>
        <p>
          Este módulo será implementado depois da operação de vendas e estoque.
        </p>
      </div>
    );
  const data=dashboard??{revenueToday:0,revenueChange:0,realMargin:0,marginChange:0,cashDivergence:0,cashDivergenceCount:0,stockRisk:0,stockRiskThreshold:5,lateDeliveries:0,deliveryAlertMinutes:45,rejectedInvoices:0,revenueTrend:[0,0],marginTrend:[0,0]};
  const cards=[
    {id:"revenue",label:"Receita hoje",value:money(data.revenueToday),detail:`${data.revenueChange>=0?"+":""}${data.revenueChange.toLocaleString("pt-BR")}% vs. ontem`,trend:data.revenueTrend,tone:data.revenueChange>=0?"good":"danger"},
    {id:"margin",label:"Margem real",value:`${data.realMargin.toLocaleString("pt-BR")}%`,detail:`${data.marginChange>=0?"+":""}${data.marginChange.toLocaleString("pt-BR")} p.p. vs. ontem`,trend:data.marginTrend,tone:data.marginChange>=0?"good":"danger"},
    {id:"cash",label:"Divergência de caixa",value:money(data.cashDivergence),detail:`${data.cashDivergenceCount} ${data.cashDivergenceCount===1?"caixa divergente":"caixas divergentes"}`,trend:[0,data.cashDivergence],tone:data.cashDivergence>0?"danger":"good"},
    {id:"stock",label:"Itens com risco de ruptura",value:String(data.stockRisk),detail:`Saldo atual ≤ ${data.stockRiskThreshold} unidades`,trend:[0,data.stockRisk],tone:data.stockRisk>0?"warning":"good"},
    {id:"delivery",label:`Entregas acima de ${data.deliveryAlertMinutes} min`,value:String(data.lateDeliveries),detail:"Em atraso ou concluídas fora do limite",trend:[0,data.lateDeliveries],tone:data.lateDeliveries>0?"danger":"good"},
    {id:"invoice",label:"NF-e rejeitadas",value:String(data.rejectedInvoices),detail:"Documentos rejeitados hoje",trend:[0,data.rejectedInvoices],tone:data.rejectedInvoices>0?"danger":"good"},
  ];
  return (
    <>
      <div className="notice">
        <strong>Operação conectada</strong>
        <span>Vendas realizadas no PDV baixam o estoque automaticamente.</span>
      </div>
      {dashboardError&&<div className="error">Não foi possível atualizar os indicadores: {dashboardError}</div>}
      <div className={`executive-metrics ${dashboard?"":"loading"}`} aria-busy={!dashboard}>
        {cards.map(card => (
          <article key={card.id} className={card.tone}>
            <div className="metric-card-heading"><span className="metric-label"><span>{card.label}</span><span className={`metric-beacon ${dashboard ? card.tone : "pending"}`} role="img" aria-label={!dashboard ? "Carregando indicador" : card.tone === "danger" ? "Alerta" : card.tone === "warning" ? "Atenção" : "Situação normal"} title={!dashboard ? "Carregando indicador" : card.tone === "danger" ? "Alerta" : card.tone === "warning" ? "Atenção" : "Situação normal"}><i /></span></span><DashboardIcon name={card.id}/></div>
            <strong>{card.value}</strong>
            <div className="metric-card-footer"><small>{card.detail}</small><Sparkline values={card.trend}/></div>
          </article>
        ))}
      </div>
      {dashboard&&<section className="executive-analysis" aria-label="Análise operacional dos últimos sete dias">
        <article className="executive-chart"><header><div><small>DESEMPENHO DA FILIAL</small><h2>Receita e resultado dos últimos 7 dias</h2><p>Resultado bruto: vendas menos custo dos produtos vendidos.</p></div><strong>{money(data.revenueTrend.reduce((sum,value)=>sum+value,0))}</strong></header><RevenueLineChart values={data.revenueTrend} results={dashboard.grossResultTrend}/></article>
        <article className="executive-alerts"><header><div><small>ACOMPANHAMENTO</small><h2>Pontos de atenção</h2><p>Situação da filial selecionada.</p></div></header><ul><li><span>Produtos com estoque baixo</span><strong>{data.stockRisk}</strong></li><li><span>Entregas fora do prazo</span><strong>{data.lateDeliveries}</strong></li><li><span>Caixas com divergência hoje</span><strong>{data.cashDivergenceCount}</strong></li><li><span>Notas rejeitadas hoje</span><strong>{data.rejectedInvoices}</strong></li></ul></article>
      </section>}
      <div className="modules">
        {[
          ["PDV", "Realize uma venda"],
          ["Estoque", "Consulte e ajuste saldos"],
          ["Produtos", "Cadastre novos itens"],
        ].map(([name, description], i) => (
          <article key={name} onClick={() => onNavigate(name)}>
            <i>{`0${i + 1}`}</i>
            <div>
              <h3>{name}</h3>
              <p>{description}</p>
            </div>
            <b>→</b>
          </article>
        ))}
      </div>
    </>
  );
}
function RevenueLineChart({values,results}:{values:number[];results?:Array<number|null>}){
  const validResults=results?.filter((value):value is number=>value!==null)??[], max=Math.max(...values,...validResults,1), min=Math.min(...validResults,0), range=max-min||1, count=Math.max(values.length-1,1), point=(value:number,index:number)=>({x:40+index/count*520,y:150-((value-min)/range)*110});
  const markers=new Set([0,Math.round(count/3),Math.round(count*2/3),count]);
  return <div className="executive-line-chart"><div className="executive-chart-legend"><span><i className="revenue"/>Receita</span><span><i className="profit"/>Resultado bruto positivo</span><span><i className="loss"/>Prejuízo bruto</span></div><svg viewBox="0 0 600 190" role="img" aria-label={`Receita: ${values.map(value=>money(value)).join(", ")}. Resultado bruto: ${results?.map(value=>value===null?"custo não informado":money(value)).join(", ")??"indisponível"}.`} preserveAspectRatio="none"><path className="executive-grid" d="M40 40H560M40 95H560M40 150H560"/><polyline className="executive-revenue-line" points={values.map((value,index)=>{const p=point(value,index);return `${p.x},${p.y}`}).join(" ")}/>{values.map((value,index)=>{if(!markers.has(index))return null;const p=point(value,index);return <g key={index}><circle cx={p.x} cy={p.y} r="4"/><text x={p.x} y={p.y-10} textAnchor="middle">{money(value)}</text></g>})}{results?.map((value,index)=>{if(value===null)return null;const p=point(value,index),previous=index>0?results[index-1]:null,prev=previous==null?null:point(previous,index-1);return <g key={`result-${index}`} className={value<0?"gross-loss":"gross-profit"}>{prev&&<line x1={prev.x} y1={prev.y} x2={p.x} y2={p.y}/>}<circle cx={p.x} cy={p.y} r="3"/></g>})}</svg><div className="executive-line-dates">{values.map((_,index)=>{const date=new Date();date.setDate(date.getDate()-(values.length-1-index));return <span key={index}>{new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",timeZone:"America/Sao_Paulo"}).format(date)}</span>})}</div>{results?.some(value=>value===null)&&<p className="executive-cost-note">Resultado indisponível nos dias com produtos sem custo cadastrado.</p>}</div>;
}
function DashboardIcon({name}:{name:string}){
  const common={width:25,height:25,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.7,strokeLinecap:"round" as const,strokeLinejoin:"round" as const,"aria-hidden":true};
  if(name==="revenue")return <svg {...common}><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/><path d="m3 6 5-3 5 3 7-4"/></svg>;
  if(name==="margin")return <svg {...common}><path d="m3 17 6-6 4 3 8-9"/><path d="M15 5h6v6"/></svg>;
  if(name==="cash")return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/></svg>;
  if(name==="stock")return <svg {...common}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.7 7.5 4 7.5-4M12 12v9"/></svg>;
  if(name==="delivery")return <svg {...common}><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></svg>;
  return <svg {...common}><path d="M6 3h9l4 4v14H6zM15 3v5h4"/><path d="M9 13h6M9 17h4"/></svg>;
}
function Sparkline({values}:{values:number[]}){
  const safe=values.length>1?values:[0,...values],min=Math.min(...safe),max=Math.max(...safe),range=max-min||1,points=safe.map((value,index)=>`${(index/(safe.length-1))*64},${25-((value-min)/range)*20}`).join(" ");
  return <svg className="sparkline" viewBox="0 0 64 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={points}/></svg>;
}
function Products({
  products,
  token,
  onCreated,
  canEdit,
}: {
  products: Product[];
  token: string;
  canEdit: boolean;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [scannerOpen, setScannerOpen] = useState(false),
    [mobileScannerOpen, setMobileScannerOpen] = useState(false),
    [barcode, setBarcode] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const barcodeInputRef=useRef<HTMLInputElement>(null), barcodeFallbackTimer=useRef<number|undefined>(undefined);
  function startBarcodeReader(){window.clearTimeout(barcodeFallbackTimer.current);setBarcode("");barcodeInputRef.current?.focus();setMessage("Aguardando leitura da pistola USB…");barcodeFallbackTimer.current=window.setTimeout(()=>{setMobileScannerOpen(true);setMessage("Não recebemos uma leitura da pistola. Use o QR Code no celular.")},2500)}
  function updateBarcode(value:string){window.clearTimeout(barcodeFallbackTimer.current);setMessage("");setBarcode(value.trim())}
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      const image = form.get("image");
      let imageDataUrl: string | undefined;
      if (image instanceof File && image.size > 0) {
        if (!image.type.startsWith("image/")) throw Error("Escolha uma imagem válida.");
        if (image.size > 500 * 1024) throw Error("A foto deve ter no máximo 500 KB.");
        imageDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(Error("Não foi possível ler a foto."));
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(image);
        });
      }
      const product = await request<Product>("/products", token, {
        method: "POST",
        body: JSON.stringify({
          sku: form.get("sku"),
          barcode: form.get("barcode") || undefined,
          name: form.get("name"),
          imageDataUrl,
          price: Number(form.get("price")),
          cost: Number(form.get("cost") || 0),
          ncm: form.get("ncm") || undefined,
        }),
      });
      const quantity = Number(form.get("quantity"));
      if (quantity > 0)
        await request("/inventory/adjustments", token, {
          method: "POST",
          body: JSON.stringify({
            productId: product.id,
            quantity,
            note: "Estoque inicial",
          }),
        });
      setOpen(false);
      setBarcode("");
      setError("");
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function importList(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      quantity = Number(f.get("quantity")),
      lines = String(f.get("list") ?? "")
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);
    try {
      const batch = Date.now().toString(36).toUpperCase(),
        items = lines.map((line, index) => {
          const match = line.match(/^(.*?)\s+R\$\s*([\d.,]+)$/i);
          if (!match)
            throw Error(`Linha ${index + 1} inválida: use Nome R$ 0,00`);
          const price = Number(match[2].replace(/\./g, "").replace(",", "."));
          if (!Number.isFinite(price))
            throw Error(`Preço inválido na linha ${index + 1}`);
          const name = match[1].trim().replace(/(\d)\s+ml\b/gi, "$1ml");
          return {
            sku: `IMP-${batch}-${String(index + 1).padStart(3, "0")}`,
            name,
            price,
            quantity,
          };
        });
      const result = await request<{ created: number }>(
        "/products/import",
        token,
        { method: "POST", body: JSON.stringify({ items }) },
      );
      setImportOpen(false);
      setMessage(
        `${result.created} produtos importados com ${quantity} unidades cada.`,
      );
      setError("");
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <div className="toolbar">
        <p>{products.length} produtos cadastrados</p>
        <div className="toolbar-actions">
          <button
            className="secondary"
            onClick={() => {
              setImportOpen(!importOpen);
              setOpen(false);
            }}
          >
            {importOpen ? "Cancelar importação" : "Importar lista"}
          </button>
          <button
            onClick={() => {
              setOpen(!open);
              setImportOpen(false);
            }}
          >
            {open ? "Cancelar" : "Novo produto"}
          </button>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}
      {importOpen && (
        <form className="bulk-import" onSubmit={importList}>
          <label>
            Produtos, um por linha
            <textarea
              name="list"
              rows={10}
              placeholder="Original Lata 350ml R$ 6,00"
              required
            />
          </label>
          <label>
            Quantidade inicial
            <input
              name="quantity"
              type="number"
              min="0"
              step="0.001"
              defaultValue="100"
              required
            />
          </label>
          <button>Importar produtos</button>
          <small>
            Formato: Nome do produto R$ 0,00. Espaços antes de “ml” são
            removidos automaticamente.
          </small>
        </form>
      )}
      {open && (
        <form className="product-form product-form-wide" onSubmit={submit}>
          <label>
            SKU
            <input name="sku" required />
          </label>
          <label>
            Código de barras
            <span className="barcode-input">
              <input ref={barcodeInputRef} name="barcode" value={barcode} onChange={(e) => updateBarcode(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="Leia ou digite" />
              <button type="button" className="secondary" onClick={startBarcodeReader}>Ler código</button>
            </span>
          </label>
          <label>
            Nome
            <input name="name" required minLength={2} />
          </label>
          <label className="product-image-field">
            Foto do produto
            <small>PNG, JPG ou WebP; até 500 KB. Aparece no Menu Digital por QRCode.</small>
            <input name="image" type="file" accept="image/png,image/jpeg,image/webp" />
          </label>
          <label>
            Preço
            <input name="price" type="number" min="0" step="0.01" required />
          </label>
          <label>
            Custo unitário
            <input name="cost" type="number" min="0" step="0.0001" defaultValue="0" required />
          </label>
          <label>
            Quantidade inicial
            <input
              name="quantity"
              type="number"
              min="0"
              step="0.001"
              defaultValue="0"
              required
            />
          </label>
          <label>
            NCM
            <input name="ncm" minLength={8} maxLength={8} />
          </label>
          <button>Salvar produto</button>
        </form>
      )}
      {scannerOpen && <BarcodeScanner onClose={() => setScannerOpen(false)} onUseMobile={() => { setScannerOpen(false); setMobileScannerOpen(true); }} onRead={(code) => {
        const existing = products.find((product) => product.barcode === code);
        setBarcode(code);
        setScannerOpen(false);
        setError(existing ? `Este código já pertence a ${existing.name}.` : "");
        setMessage(existing ? "" : `Código ${code} lido com sucesso.`);
      }} />}
      {mobileScannerOpen&&<MobileScannerPair token={token} onClose={()=>setMobileScannerOpen(false)} onRead={(code)=>{const existing=products.find(product=>product.barcode===code);setBarcode(code);setMobileScannerOpen(false);setError(existing?`Este código já pertence a ${existing.name}.`:"");setMessage(existing?"":`Código ${code} lido com sucesso.`)}}/>}
      <div className="table products-table">
        <div className="product-row head">
          <span>SKU</span>
          <span>Código de barras</span>
          <span>Produto</span>
          <span>NCM</span>
          <span>Preço</span>
          <span>Custo</span>
          <span>Quantidade</span>
          <span>Cadastro</span>
        </div>
        {products.map((p) => (
          <div className="product-row" key={p.id}>
            <span>{p.sku}</span>
            <span>{p.barcode ?? "—"}</span>
            <div><strong>{p.name}</strong>{canEdit&&<ProductImageEditor product={p} token={token} onSaved={onCreated}/>}</div>
            <span>{p.ncm ?? "—"}</span>
            <span>{money(p.price)}</span>
            <ProductCostEditor product={p} token={token} onSaved={onCreated}/>
            <b>{p.quantity ?? 0}</b>
            <time>{new Date(p.createdAt).toLocaleString("pt-BR")}</time>
          </div>
        ))}
      </div>
    </>
  );
}
function ProductImageEditor({product,token,onSaved}:{product:Product;token:string;onSaved:()=>void}) {
  const [file,setFile]=useState<File|null>(null),[open,setOpen]=useState(false),[status,setStatus]=useState(""),[saving,setSaving]=useState(false);
  async function save(imageDataUrl:string|null){setSaving(true);setStatus("");try{await request(`/products/${product.id}/image`,token,{method:"PUT",body:JSON.stringify({imageDataUrl})});setFile(null);setOpen(false);setStatus("Foto salva.");onSaved()}catch(e){setStatus((e as Error).message)}finally{setSaving(false)}}
  return <div className="product-image-editor">{product.imageDataUrl&&<img className="product-image-preview" src={product.imageDataUrl} alt={`Foto de ${product.name}`}/>}<button type="button" className="secondary" onClick={()=>setOpen(!open)}>{open?"Cancelar":product.imageDataUrl?"Alterar foto":"Adicionar foto"}</button>{open&&<div><input aria-label={`Foto de ${product.name}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/><small>PNG, JPG ou WebP; até 500 KB.</small><button type="button" disabled={!file||saving} onClick={async()=>{try{if(file)await save(await readImage(file))}catch(e){setStatus((e as Error).message)}}}>Salvar foto</button>{product.imageDataUrl&&<button type="button" className="secondary" disabled={saving} onClick={()=>void save(null)}>Remover foto</button>}</div>}{status&&<small role="status">{status}</small>}</div>;
}
function ProductCostEditor({product,token,onSaved}:{product:Product;token:string;onSaved:()=>void}){
  const [cost,setCost]=useState(product.cost??0),[saving,setSaving]=useState(false),[status,setStatus]=useState("");
  useEffect(()=>setCost(product.cost??0),[product.cost]);
  return <form className="product-cost-editor" onSubmit={async event=>{event.preventDefault();setSaving(true);setStatus("");try{await request(`/products/${product.id}/cost`,token,{method:"PUT",body:JSON.stringify({cost})});setStatus("✓");onSaved()}catch{setStatus("!")}finally{setSaving(false)}}}><input aria-label={`Custo de ${product.name}`} type="number" min="0" step="0.0001" value={cost} onChange={event=>{setCost(Number(event.target.value));setStatus("")}}/><button type="submit" disabled={saving} title={status==="!"?"Não foi possível salvar o custo":undefined}>{saving?"…":status||"Salvar"}</button></form>;
}
function Inventory({
  token,
  onChange,
}: {
  token: string;
  onChange: () => void;
}) {
  const [stock, setStock] = useState<Stock[]>([]);
  const [movements, setMovements] = useState<
    Array<{
      id: string;
      product: string;
      type: string;
      quantity: number;
      note: string;
      createdAt: string;
    }>
  >([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileScannerOpen, setMobileScannerOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const load = useCallback(
    () =>
      Promise.all([
        request<Stock[]>("/inventory", token),
        request<typeof movements>("/inventory/movements", token),
      ]).then(([s, m]) => {
        setStock(s);
        setMovements(m);
      }),
    [token],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = e.currentTarget;
    const form = new FormData(target);
    try {
      await request("/inventory/adjustments", token, {
        method: "POST",
        body: JSON.stringify({
          productId: form.get("productId"),
          quantity: Number(form.get("quantity")),
          note: form.get("note"),
        }),
      });
      setError("");
      setMessage("Movimento registrado com sucesso.");
      await load();
      onChange();
      target.reset();
      setProductId("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <form className="stock-form" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        {message && <div className="success">{message}</div>}
        <label>
          Produto
          <select name="productId" required value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Selecione</option>
            {stock.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — saldo {p.quantity}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="secondary scan-stock" onClick={() => { setMobileScannerOpen(true); setMessage("Use o QR Code para ler com o celular."); }}>Ler código</button>
        <label>
          Quantidade
          <input
            name="quantity"
            type="number"
            step="0.001"
            placeholder="Use negativo para saída"
            required
          />
        </label>
        <label>
          Motivo
          <input name="note" defaultValue="Entrada de mercadoria" required />
        </label>
        <button>Registrar movimento</button>
      </form>
      {scannerOpen && <BarcodeScanner onClose={() => setScannerOpen(false)} onUseMobile={() => { setScannerOpen(false); setMobileScannerOpen(true); }} onRead={(code) => {
        const product = stock.find((item) => item.barcode === code);
        setScannerOpen(false);
        if (!product) {
          setError(`Nenhum produto encontrado para o código ${code}.`);
          setMessage("");
          return;
        }
        setProductId(product.id);
        setError("");
        setMessage(`${product.name} selecionado — saldo atual: ${product.quantity}.`);
      }} />}
      {mobileScannerOpen&&<MobileScannerPair token={token} onClose={()=>setMobileScannerOpen(false)} onRead={(code)=>{const product=stock.find(item=>item.barcode===code);setMobileScannerOpen(false);if(!product){setError(`Nenhum produto encontrado para o código ${code}.`);setMessage("");return}setProductId(product.id);setError("");setMessage(`${product.name} selecionado — saldo atual: ${product.quantity}.`)}}/>}
      <h2 className="subtitle">Saldos</h2>
      <div className="stock-grid">
        {stock.map((p) => (
          <article className="stock-product-card" key={p.id}>
            {p.imageDataUrl ? <img className="stock-product-image" src={p.imageDataUrl} alt={`Foto de ${p.name}`} /> : <span className="stock-product-image stock-product-placeholder" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>}
            <div className="stock-product-info">
            <span>{p.sku}</span>
            <strong>{p.name}</strong>
            <b className={p.quantity <= 5 ? "low" : ""}>{p.quantity}</b>
            <small>unidades</small>
            </div>
          </article>
        ))}
      </div>
      <h2 className="subtitle">Últimos movimentos</h2>
      <div className="table stock-movements">
        <div className="movement head">
          <span>Produto</span>
          <span>Tipo</span>
          <span>Quantidade</span>
          <span>Motivo</span>
        </div>
        {movements.slice(0, 8).map((m) => (
          <div className="movement" key={m.id}>
            <strong>{m.product}</strong>
            <span>{m.type}</span>
            <span className={m.quantity < 0 ? "negative" : "positive"}>
              {m.quantity > 0 ? "+" : ""}
              {m.quantity}
            </span>
            <span>{m.note}</span>
          </div>
        ))}
      </div>
    </>
  );
}
function Pdv({
  token,
  products,
  segment,
  onSale,
}: {
  token: string;
  products: Product[];
  segment?: string;
  onSale: () => void;
}) {
  const [stock, setStock] = useState<Stock[]>([]);
  const [search, setSearch] = useState("");
  const [calculating, setCalculating] = useState<Stock | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [method, setMethod] = useState("PIX");
  const [channel, setChannel] = useState<"PDV"|"DELIVERY">("PDV");
  const [message, setMessage] = useState("");
  const [mobileScannerOpen, setMobileScannerOpen] = useState(false);
  const [barcode, setBarcode] = useState("");
  const barcodeInputRef=useRef<HTMLInputElement>(null), scannerFallbackTimer=useRef<number|undefined>(undefined);
  const load = useCallback(
    () =>
      Promise.all([
        request<Stock[]>("/inventory", token),
        request<Order[]>("/sales/orders", token),
      ]).then(([s, o]) => {
        setStock(s);
        setOrders(o);
      }),
    [token],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const total = products.reduce(
    (sum, p) => sum + (cart[p.id] ?? 0) * p.price,
    0,
  );
  function addQuantity(product: Stock, quantity: number) {
    const inCart = cart[product.id] ?? 0;
    if (!product.active || quantity <= 0 || inCart + quantity > product.quantity) {
      setMessage(`Estoque insuficiente para ${product.name}. Disponível: ${Math.max(0, product.quantity - inCart)}.`);
      return false;
    }
    setCart(old => ({ ...old, [product.id]: (old[product.id] ?? 0) + quantity }));
    setMessage("");
    return true;
  }
  function addByBarcode(code: string) {
    window.clearTimeout(scannerFallbackTimer.current);
    const normalized = code.trim();
    const product = stock.find((item) => item.barcode === normalized);
    if (!product) {
      setMessage(`Código ${normalized || "não informado"} não cadastrado.`);
      return;
    }
    const inCart = cart[product.id] ?? 0;
    if (product.quantity <= inCart) {
      setMessage(`Estoque insuficiente para ${product.name}.`);
      return;
    }
    addQuantity(product, 1);
    setBarcode("");
  }
  async function checkout() {
    try {
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([productId, quantity]) => ({ productId, quantity }));
      const order = await request<Order>("/sales/checkout", token, {
        method: "POST",
        body: JSON.stringify({ items, paymentMethod: method, channel }),
      });
      setCart({});
      setMessage(`Venda #${order.number} concluída — ${money(order.total)}`);
      await load();
      onSale();
    } catch (err) {
      setMessage((err as Error).message);
    }
  }
  async function markDelivered(orderId:string){try{await request(`/sales/orders/${orderId}/deliver`,token,{method:"POST"});setMessage("Entrega concluída e tempo registrado.");await load();onSale()}catch(err){setMessage((err as Error).message)}}
  function startReader(){window.clearTimeout(scannerFallbackTimer.current);setBarcode("");barcodeInputRef.current?.focus();setMessage("Aguardando leitura da pistola USB…");scannerFallbackTimer.current=window.setTimeout(()=>{setMobileScannerOpen(true);setMessage("Pistola sem leitura. Leia o QR Code para usar o celular.")},2500)}
  return (
    <div className="pdv">
      <section>
        <form className="pdv-scanner" onSubmit={(event) => { event.preventDefault(); addByBarcode(barcode); }}>
          <label>Código de barras<input ref={barcodeInputRef} value={barcode} onChange={(e) => {window.clearTimeout(scannerFallbackTimer.current);setMessage("");setBarcode(e.target.value)}} autoComplete="off" inputMode="numeric" autoFocus placeholder="Use a pistola ou digite o código" /></label>
          <button type="submit">Adicionar</button>
          <button type="button" className="secondary" onClick={startReader}>Ler código</button>
        </form>
        {mobileScannerOpen&&<MobileScannerPair token={token} onClose={()=>setMobileScannerOpen(false)} onRead={addByBarcode}/>}
        <div className="pdv-catalog-heading"><div><h2>Produtos</h2><p>{segment === "PAINT_STORE" ? "Toque no produto para adicionar ou calcule a quantidade por área." : "Toque no produto para adicionar à venda."}</p></div><a href="#venda-atual">Ver venda · {Object.values(cart).reduce((a,b)=>a+b,0)} item(ns)</a></div>
        <label className="pdv-search">Buscar produto<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome, SKU ou código de barras" /></label>
        <div className="product-cards">
          {stock.filter(p=>p.active && `${p.name} ${p.sku} ${p.barcode??""}`.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))).map((p) => (
            <article className="pdv-product-tile" key={p.id}>
              <button type="button" className="pdv-product-select" disabled={p.quantity <= (cart[p.id]??0)} onClick={()=>addQuantity(p,1)} aria-label={`Adicionar ${p.name} à venda`}>
              {p.imageDataUrl?<img className="pdv-product-image" src={p.imageDataUrl} alt={`Foto de ${p.name}`}/>:<span className="pdv-product-image placeholder" aria-hidden="true">{p.name.slice(0,1).toUpperCase()}</span>}
              <span className="pdv-product-details"><small>{p.sku}</small><strong>{p.name}</strong><b>{money(p.price)}</b><small>Disponível: {Math.max(0,p.quantity-(cart[p.id]??0))}</small></span>
              </button>
              <div className={`pdv-product-actions${segment === "PAINT_STORE" ? "" : " single-action"}`}><button type="button" disabled={p.quantity <= (cart[p.id]??0)} onClick={()=>addQuantity(p,1)}>+ Adicionar</button>{segment === "PAINT_STORE" && <button type="button" className="secondary" onClick={()=>setCalculating(p)} aria-label={`Calcular m² para ${p.name}`}>Calcular m²</button>}</div>
            </article>
          ))}
        </div>
        {stock.filter(p=>p.active && `${p.name} ${p.sku} ${p.barcode??""}`.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))).length===0&&<p className="muted">Nenhum produto encontrado.</p>}
        {calculating&&<ProductAreaCalculator product={calculating} available={Math.max(0,calculating.quantity-(cart[calculating.id]??0))} onClose={()=>setCalculating(null)} onAdd={quantity=>{if(addQuantity(calculating,quantity))setCalculating(null)}}/>}
        <h2 className="subtitle">Vendas recentes</h2>
        {orders.slice(0, 5).map((o) => (
          <div className="order" key={o.id}>
            <span>#{o.number}</span>
            <strong>{money(o.total)}</strong>
            <small>{o.channel==="DELIVERY"||o.channel==="ENTREGA"?(o.deliveredAt?"Entrega concluída":"Entrega em andamento"):o.paymentMethod}</small>
            {(o.channel==="DELIVERY"||o.channel==="ENTREGA")&&!o.deliveredAt&&<button type="button" className="secondary order-deliver" onClick={()=>void markDelivered(o.id)}>Marcar entregue</button>}
          </div>
        ))}
      </section>
      <aside className="cart" id="venda-atual">
        <h2>Venda atual</h2>
        {products
          .filter((p) => cart[p.id])
          .map((p) => (
            <div className="cart-item" key={p.id}>
              <span>{p.name}</span>
              <div>
                <button
                  aria-label={`Remover uma unidade de ${p.name}`}
                  onClick={() =>
                    setCart((old) => ({
                      ...old,
                      [p.id]: Math.max(0, old[p.id] - 1),
                    }))
                  }
                >
                  −
                </button>
                <b>{cart[p.id]}</b>
                <button aria-label={`Adicionar uma unidade de ${p.name}`} disabled={(cart[p.id]??0) >= (stock.find(item=>item.id===p.id)?.quantity??0)} onClick={() => { const item=stock.find(item=>item.id===p.id); if(item)addQuantity(item,1); }}>
                  +
                </button>
              </div>
              <strong>{money(p.price * cart[p.id])}</strong>
            </div>
          ))}
        {!Object.values(cart).some(Boolean) && (
          <p className="muted">Clique em um produto para adicionar.</p>
        )}
        <div className="total">
          <span>Total</span>
          <strong>{money(total)}</strong>
        </div>
        <label>
          Tipo da venda
          <select value={channel} onChange={(e) => setChannel(e.target.value as "PDV"|"DELIVERY")}>
            <option value="PDV">Balcão / loja</option>
            <option value="DELIVERY">Entrega</option>
          </select>
        </label>
        <label>
          Pagamento
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="PIX">PIX</option>
            <option value="DINHEIRO">Dinheiro</option>
            <option value="CREDITO">Crédito</option>
            <option value="DEBITO">Débito</option>
          </select>
        </label>
        <button disabled={total === 0} onClick={checkout}>
          Finalizar venda
        </button>
        {message && (
          <div className={message.startsWith("Venda") ? "success" : "error"}>
            {message}
          </div>
        )}
      </aside>
    </div>
  );
}
function ProductAreaCalculator({product,available,onClose,onAdd}:{product:Stock;available:number;onClose:()=>void;onAdd:(quantity:number)=>void}) {
  const [area,setArea]=useState(""),[coverage,setCoverage]=useState(""),[loss,setLoss]=useState("10");
  const areaNumber=Number(area),coverageNumber=Number(coverage),lossNumber=Number(loss);
  const quantity=calculateProductUnits(areaNumber,coverageNumber,lossNumber)??0;
  const valid=quantity>0;
  return <div className="modal-backdrop" onClick={onClose}><section className="pdv-area-modal" role="dialog" aria-modal="true" aria-labelledby="pdv-area-title" onClick={event=>event.stopPropagation()}><div className="pdv-area-heading"><div><small>CALCULAR QUANTIDADE</small><h2 id="pdv-area-title">{product.name}</h2></div><button type="button" className="secondary" onClick={onClose} aria-label="Fechar calculadora">Fechar</button></div><p>Informe a área e o rendimento indicado pelo fabricante para cada unidade.</p><label>Área a cobrir (m²)<input type="number" min="0" step="any" inputMode="decimal" value={area} onChange={e=>setArea(e.target.value)} placeholder="Ex.: 25" /></label><label>Rendimento por unidade (m²)<input type="number" min="0" step="any" inputMode="decimal" value={coverage} onChange={e=>setCoverage(e.target.value)} placeholder="Ex.: 5" /></label><label>Margem de perda (%)<input type="number" min="0" max="100" step="any" inputMode="decimal" value={loss} onChange={e=>setLoss(e.target.value)}/></label>{valid&&<div className="pdv-area-result"><span>Quantidade estimada</span><strong>{quantity} unidade(s)</strong><span>Total: {money(quantity*product.price)}</span><small>Disponível para adicionar: {available}. Confirme o rendimento e as condições de aplicação.</small></div>}{valid&&quantity>available&&<p className="error">Quantidade maior que o estoque disponível.</p>}<button type="button" disabled={!valid||quantity>available} onClick={()=>onAdd(quantity)}>Adicionar à venda</button></section></div>;
}
function Cash({ token, onChange, onCashStatus }: { token: string; onChange: () => void; onCashStatus: (open: boolean) => void }) {
  type State = {
    session: null | { id: string; openedAt: string };
    summary: null | {
      expectedCash: number;
      sales: number;
      supplies: number;
      withdrawals: number;
      byPayment: Record<string, number>;
    };
    movements: Array<{
      id: string;
      type: string;
      amount: number;
      note: string;
      createdAt: string;
      actorName?: string | null;
    }>;
  };
  const [state, setState] = useState<State>({
    session: null,
    summary: null,
    movements: [],
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () => request<State>("/cash/current", token).then(next => { setState(next); onCashStatus(Boolean(next.session)); setLoaded(true); setError(""); }),
    [token, onCashStatus],
  );
  useEffect(() => {
    void load().catch(e => setError(`Não foi possível consultar o caixa: ${(e as Error).message}`)).finally(() => setLoading(false));
  }, [load]);
  async function action(path: string, body: object) {
    if (saving) return;
    setSaving(true);
    try {
      await request(`/cash/${path}`, token, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setError("");
      await load();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <div className="detail" role="status">Consultando o caixa da filial…</div>;
  if (!loaded) return <div className="detail"><div className="error" role="alert">{error}</div><button type="button" onClick={() => { setLoading(true); void load().catch(e => setError((e as Error).message)).finally(() => setLoading(false)); }}>Tentar novamente</button></div>;
  if (!state.session)
    return (
      <div className="detail">
        <h2>Caixa fechado</h2>
        <p>Abra o caixa antes de realizar vendas.</p>
        {error && <div className="error">{error}</div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action("open", { openingAmount: Number(f.get("amount")) });
          }}
        >
          <label>
            Fundo de troco
            <input
              name="amount"
              type="number"
              min="0"
              step="0.01"
              defaultValue="100"
            />
          </label>
          <button disabled={saving}>{saving ? "Abrindo…" : "Abrir caixa"}</button>
        </form>
      </div>
    );
  return (
    <>
      <div className="cash-summary">
        <article>
          <span>Vendas</span>
          <strong>{money(state.summary?.sales ?? 0)}</strong>
        </article>
        <article>
          <span>Dinheiro esperado</span>
          <strong>{money(state.summary?.expectedCash ?? 0)}</strong>
        </article>
        <article>
          <span>Suprimentos</span>
          <strong>{money(state.summary?.supplies ?? 0)}</strong>
        </article>
        <article>
          <span>Sangrias</span>
          <strong>{money(state.summary?.withdrawals ?? 0)}</strong>
        </article>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="cash-actions">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action("movements", {
              type: f.get("type"),
              amount: Number(f.get("amount")),
              note: f.get("note"),
            });
          }}
        >
          <select name="type">
            <option value="SUPPLY">Suprimento</option>
            <option value="WITHDRAWAL">Sangria</option>
          </select>
          <input
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Valor"
            required
          />
          <input name="note" placeholder="Motivo" required />
          <button disabled={saving}>{saving ? "Aguarde…" : "Registrar"}</button>
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void action("close", { declaredAmount: Number(f.get("declared")) });
          }}
        >
          <input
            name="declared"
            type="number"
            min="0"
            step="0.01"
            placeholder="Dinheiro contado"
            required
          />
          <button disabled={saving}>{saving ? "Aguarde…" : "Fechar caixa"}</button>
        </form>
      </div>
      <h2 className="subtitle">Movimentos do caixa</h2>
      <div className="table cash-movements">
        <div className="movement head"><strong>Tipo</strong><span>Valor</span><span>Motivo</span><span>Data e hora</span><span>Usuário</span></div>
        {state.movements.map((m) => (
          <div className="movement" key={m.id}>
            <strong>{m.type}</strong>
            <span>{money(m.amount)}</span>
            <span>{m.note}</span>
            <span>{m.createdAt ? new Date(m.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Não informada"}</span>
            <span>{m.actorName ?? "Não registrado"}</span>
          </div>
        ))}
      </div>
    </>
  );
}
function Users({ token, roles }: { token: string; roles: string[] }) {
  const [users, setUsers] = useState<
      Array<{
        id: string;
        name: string;
        email: string;
        access?: string;
        roles: string[];
        status?: string;
      }>
    >([]),
    [open, setOpen] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const load = useCallback(
    () => request<typeof users>("/auth/users", token).then(setUsers),
    [token],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = e.currentTarget,
      f = new FormData(target);
    try {
      await request("/auth/users", token, {
        method: "POST",
        body: JSON.stringify({
          name: f.get("name"),
          username: f.get("username"),
          password: f.get("password"),
          role: f.get("role"),
        }),
      });
      target.reset();
      setOpen(false);
      setError("");
      setMessage("Usuário criado com sucesso.");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function changeRole(id:string, role:string) {
    try { await request(`/auth/users/${id}/role`, token, { method:"PATCH", body:JSON.stringify({role}) }); setMessage("Acesso atualizado."); await load(); }
    catch (err) { setError((err as Error).message); }
  }
  const labels: Record<string, string> = {
    ADMIN: "Administrador",
    MANAGER: "Gerente",
    SELLER: "Vendedor",
    CASHIER: "Caixa",
    STOCK: "Estoque",
  };
  return (
    <>
      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}
      <div className="toolbar">
        <p>{users.length} usuário(s) cadastrado(s)</p>
        <button onClick={() => setOpen((v) => !v)}>
          {open ? "Cancelar" : "Novo usuário"}
        </button>
      </div>
      {open && (
        <form className="user-form" onSubmit={submit}>
          <label>
            Nome
            <input name="name" minLength={2} required />
          </label>
          <label>
            Nome de acesso
            <input
              name="username"
              minLength={3}
              maxLength={30}
              pattern="[a-z0-9._-]+"
              placeholder="Ex.: carlos.caixa"
              required
            />
          </label>
          <label>
            Senha provisória
            <input name="password" type="password" minLength={8} required />
          </label>
          <label>
            Perfil
            <select name="role">
              <option value="SELLER">Vendedor</option>
              <option value="CASHIER">Caixa</option>
              <option value="STOCK">Estoque</option>
              {roles.includes("ADMIN") && (
                <option value="MANAGER">Gerente</option>
              )}
              {roles.includes("ADMIN") && (
                <option value="ADMIN">Administrador</option>
              )}
            </select>
          </label>
          <button>Criar usuário</button>
        </form>
      )}
      <div className="table">
        <div className="row users head">
          <span>Nome</span>
          <span>Acesso</span>
          <span>Perfil</span>
        </div>
        {users.map((u) => (
          <div className="row users" key={u.id}>
            <strong>{u.name}</strong>
            <span>{u.access ?? u.email}</span>
            {(!roles.includes("ADMIN")&&["ADMIN","MANAGER"].includes(u.roles[0]??""))?<span>{u.roles.map((role)=>labels[role]??role).join(", ")}</span>:<select aria-label={`Perfil de ${u.name}`} value={u.roles[0] ?? "SELLER"} onChange={(event)=>changeRole(u.id,event.target.value)}>
              <option value="SELLER">Vendedor</option><option value="CASHIER">Caixa</option><option value="STOCK">Estoque</option>
              {roles.includes("ADMIN")&&<><option value="MANAGER">Gerente</option><option value="ADMIN">Administrador</option></>}
            </select>}
          </div>
        ))}
      </div>
    </>
  );
}
function Branch({
  session,
  onSelect,
}: {
  session: Session;
  onSelect: (branch: BranchInfo) => void;
}) {
  type FullBranch = BranchInfo & {
    taxId: string;
    cityCode: string;
    taxRegime: string;
    stateRegistration: string;
  };
  const [branches, setBranches] = useState<FullBranch[]>([]),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(
    () =>
      request<FullBranch[]>("/branches", session.accessToken).then(setBranches),
    [session.accessToken],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = e.currentTarget,
      f = new FormData(target);
    try {
      const created = await request<FullBranch>(
        "/branches",
        session.accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            name: f.get("name"),
            taxId: f.get("taxId"),
            state: f.get("state"),
            cityCode: f.get("cityCode"),
            taxRegime: f.get("taxRegime"),
            stateRegistration: f.get("stateRegistration"),
          }),
        },
      );
      const all = [...branches, created],
        next = {
          ...session,
          tenant: {
            ...session.tenant,
            branches: all.map(({ id, name, state }) => ({ id, name, state })),
            branch: {
              id: created.id,
              name: created.name,
              state: created.state,
            },
          },
        };
      localStorage.setItem("varejo-session", JSON.stringify(next));
      setBranches(all);
      onSelect(next.tenant.branch);
      setOpen(false);
      setError("");
      target.reset();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      {error && <div className="error">{error}</div>}
      <div className="toolbar">
        <p>{branches.length} filial(is) cadastrada(s)</p>
        <button onClick={() => setOpen((v) => !v)}>
          {open ? "Cancelar" : "Nova filial"}
        </button>
      </div>
      {open && (
        <form className="branch-form" onSubmit={submit}>
          <label>
            Nome da unidade
            <input name="name" required />
          </label>
          <label>
            CNPJ
            <input name="taxId" minLength={14} required />
          </label>
          <label>
            UF
            <select name="state">
              <option>SP</option>
              <option>RJ</option>
            </select>
          </label>
          <label>
            Código IBGE
            <input name="cityCode" minLength={7} maxLength={7} required />
          </label>
          <label>
            Inscrição estadual
            <input name="stateRegistration" required />
          </label>
          <label>
            Regime tributário
            <select name="taxRegime">
              <option value="SIMPLES_NACIONAL">Simples Nacional</option>
              <option value="REGIME_NORMAL">Regime normal</option>
            </select>
          </label>
          <button>Criar filial</button>
        </form>
      )}
      <div className="branch-grid">
        {branches.map((branch) => (
          <article
            className={branch.id === session.tenant.branch?.id ? "active" : ""}
            key={branch.id}
          >
            <small>{branch.state}</small>
            <h3>{branch.name}</h3>
            <p>
              CNPJ: {branch.taxId}
              <br />
              IE: {branch.stateRegistration}
              <br />
              IBGE: {branch.cityCode}
            </p>
            <button onClick={() => onSelect(branch)}>
              {branch.id === session.tenant.branch?.id
                ? "Filial selecionada"
                : "Usar esta filial"}
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
function CommercialFiscal() {
  const [token] = useState(
    () =>
      JSON.parse(localStorage.getItem("varejo-session") ?? "{}")
        .accessToken as string,
  );
  const [settings, setSettings] = useState<{
    state: string;
    taxRegime: string;
  } | null>(null);
  const [docs, setDocs] = useState<
    Array<{
      id: string;
      orderNumber: number;
      model: string;
      status: string;
      number: number;
      accessKey: string;
    }>
  >([]);
  const [parties, setParties] = useState<
    Array<{ id: string; type: string; name: string; document: string }>
  >([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState("");
  const load = useCallback(
    () =>
      Promise.all([
        request<typeof settings>("/commercial/fiscal/settings", token),
        request<typeof docs>("/commercial/fiscal/documents", token),
        request<typeof parties>("/commercial/parties", token),
        request<Order[]>("/sales/orders", token),
      ]).then(([s, d, p, o]) => {
        setSettings(s);
        setDocs(d);
        setParties(p);
        setOrders(o.filter((x) => x.status === "PAID"));
      }),
    [token],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function send(path: string, method: string, body: object) {
    try {
      await request(path, token, { method, body: JSON.stringify(body) });
      setMsg("Salvo com sucesso");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <>
      <div className="notice">
        <strong>Homologação simulada</strong>
        <span>Nenhum documento desta tela é transmitido à SEFAZ.</span>
      </div>
      <div className="fiscal-grid">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void send("/commercial/fiscal/settings", "PUT", {
              state: f.get("state"),
              taxRegime: f.get("taxRegime"),
              stateRegistration: f.get("ie"),
              cityCode: f.get("city"),
              nfeSeries: 1,
              nfceSeries: 1,
            });
          }}
        >
          <h3>Configuração fiscal</h3>
          <select name="state" defaultValue={settings?.state ?? "SP"}>
            <option>SP</option>
            <option>RJ</option>
          </select>
          <input
            name="taxRegime"
            defaultValue="SIMPLES_NACIONAL"
            placeholder="Regime"
          />
          <input name="ie" placeholder="Inscrição estadual" required />
          <input
            name="city"
            placeholder="Código IBGE (7 dígitos)"
            minLength={7}
            maxLength={7}
            required
          />
          <button>Salvar configuração</button>
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void send("/commercial/parties", "POST", {
              type: f.get("type"),
              name: f.get("name"),
              document: f.get("document"),
            });
          }}
        >
          <h3>Cliente ou fornecedor</h3>
          <select name="type">
            <option value="CUSTOMER">Cliente</option>
            <option value="SUPPLIER">Fornecedor</option>
          </select>
          <input name="name" placeholder="Nome" required />
          <input name="document" placeholder="CPF ou CNPJ" required />
          <button>Cadastrar</button>
        </form>
      </div>
      {msg && <div className="success">{msg}</div>}
      <div className="toolbar">
        <p>{parties.length} clientes/fornecedores</p>
        <div className="issue">
          <select id="order">
            <option value="">Escolha uma venda</option>
            {orders.map((o) => (
              <option value={o.id} key={o.id}>
                Venda #{o.number} — {money(o.total)}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              const id = (document.getElementById("order") as HTMLSelectElement)
                .value;
              if (id)
                void send("/commercial/fiscal/issue", "POST", {
                  orderId: id,
                  model: "65",
                });
            }}
          >
            Simular NFC-e
          </button>
        </div>
      </div>
      <div className="table">
        <div className="row head">
          <span>Venda</span>
          <span>Modelo</span>
          <span>Status</span>
          <span>Número</span>
        </div>
        {docs.map((d) => (
          <div className="row" key={d.id}>
            <span>#{d.orderNumber}</span>
            <strong>{d.model === "65" ? "NFC-e" : "NF-e"}</strong>
            <span>{d.status}</span>
            <span>{d.number}</span>
          </div>
        ))}
      </div>
    </>
  );
}
const money = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pagesFor = (roles: string[], segment?: string) => {
  const calculator = ["Calculadora de m²"];
  const help = ["Ajuda e treinamento"];
  if (segment === "QR_SALES") {
    if (roles.some((role) => ["ADMIN", "MANAGER"].includes(role))) return ["Menu Digital por QRCode", "Produtos", "Clientes", "Configurações", ...calculator, ...help];
    if (roles.includes("SELLER")) return ["Menu Digital por QRCode", "Produtos", "Clientes", ...calculator, ...help];
    return ["Menu Digital por QRCode", ...calculator, ...help];
  }
  const studio = segment === "APPAREL_CUSTOMIZATION" ? ["Estúdio de moldes"] : [];
  const pizzeria = segment === "PIZZERIA" ? ["Pizzaria"] : [];
  const transportation = segment === "TRANSPORTATION" ? ["Transportation Detention Recovery"] : [];
  const operations = [...studio, ...pizzeria, ...transportation];
  if (roles.includes("ADMIN")) return ["Visão geral", "Caixa", "PDV", "Estoque", "Produtos", "Clientes", "Menu Digital por QRCode", "E-mail Marketing", "Transcrições de vídeo", ...operations, ...calculator, "Usuários", "Filial", "Configurações", "Fiscal", ...help];
  if (roles.includes("MANAGER")) return ["Visão geral", "Caixa", "PDV", "Estoque", "Produtos", "Clientes", "Menu Digital por QRCode", "E-mail Marketing", "Transcrições de vídeo", ...operations, ...calculator, "Usuários", ...help];
  if (roles.includes("SELLER")) return ["Visão geral", "PDV", "Produtos", "Clientes", ...(segment === "PIZZERIA" ? ["Pizzaria"] : []), ...calculator, ...help];
  if (roles.includes("STOCK")) return ["Visão geral", "Estoque", "Produtos", ...calculator, ...help];
  return ["Visão geral", "Caixa", "PDV", ...calculator, ...help];
};
