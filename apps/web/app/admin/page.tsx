"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { enablePushNotifications, hasPushNotifications } from "../push-client";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3101/api";
const money = (value: number) => Number(value ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Session = {
  accessToken: string;
  user: { name: string; email: string; roles: string[] };
};
type PlatformUser = {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
};
type AnalyticsReport={summary:{total:number;uniqueVisitors:number;today:number};daily:Array<{day:string;visits:number}>;visits:Array<{id:string;visitedAt:string;ipAddress?:string;path:string;paths:string[];pageViews:number;referrer?:string;device?:string;browser?:string;operatingSystem?:string;language?:string;timezone?:string;platform?:string;screenWidth?:number;screenHeight?:number;viewportWidth?:number;viewportHeight?:number;country?:string;region?:string;city?:string}>;pagination:{page:number;pageSize:number;total:number;totalPages:number}};
type SurveyResponse={id:string;submittedAt:string;name:string;company:string;contact:string;language?:string;ipAddress?:string;answers:Record<string,string[]>};
type LibraryDownloads={summary:{downloads:number;readers:number;lastDownloadedAt:string|null};items:Array<{id:string;email:string;title:string;language:string|null;format:string;downloads:number;downloadedAt:string|null;createdAt:string}>;events:Array<{id:string;email:string;title:string;language:string|null;format:string;downloadedAt:string;city:string|null;browser:string|null;ipAddress:string|null}>};

export default function Admin() {
  const [session, setSession] = useState<Session | null>(null),
    [items, setItems] = useState<any[]>([]),
    [users, setUsers] = useState<PlatformUser[]>([]),
    [q, setQ] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [detailMessage,setDetailMessage]=useState(""),
    [showUser, setShowUser] = useState(false),
    [detail, setDetail] = useState<any | null>(null),
    [audit, setAudit] = useState<any[]>([]),
    [analytics,setAnalytics]=useState<AnalyticsReport|null>(null),
    [surveys,setSurveys]=useState<SurveyResponse[]>([]),
    [payouts,setPayouts]=useState<any[]>([]),
    [libraryDownloads,setLibraryDownloads]=useState<LibraryDownloads|null>(null),
    [libraryPage,setLibraryPage]=useState(1),
    [analyticsError,setAnalyticsError]=useState(""),
    [surveyError,setSurveyError]=useState(""),
    [analyticsDays,setAnalyticsDays]=useState(30),
    [analyticsLoading,setAnalyticsLoading]=useState(false),
    [notificationPermission,setNotificationPermission]=useState<NotificationPermission|"unsupported">("default");
  const knownTrialIds=useRef<Set<string>|null>(null);
  const knownPayoutIds=useRef<Set<string>|null>(null);
  const knownLibraryDownloads=useRef<number|null>(null);
  async function call(path: string, body?: object) {
    if (!session) throw Error("Sessão expirada");
    const r = await fetch(API + path, {
        method: body ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${session.accessToken}`,
          "content-type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      j = await r.json().catch(() => ({}));
    if (r.status === 401) {
      localStorage.removeItem("varejo-session");
      location.replace("/");
      throw Error("Sessão expirada");
    }
    if (!r.ok)
      throw Error(
        Array.isArray(j.message)
          ? j.message.join(", ")
          : (j.message ?? "Operação não concluída"),
      );
    return j;
  }
  async function load() {
    try {
      const [trials, platformUsers, qrPayouts, englishDownloads] = await Promise.all([
        call("/platform/trials"),
        call("/platform/users"),
        call("/platform/qr-payouts"),
        call("/platform/library-downloads"),
      ]);
      setItems(trials);
      setUsers(platformUsers);
      setPayouts(qrPayouts);
      setLibraryDownloads(englishDownloads);
      setError("");
      try{setSurveys(await call("/analytics/surveys"));setSurveyError("")}catch(e){setSurveyError((e as Error).message)}
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function loadAnalytics(days=analyticsDays,page=1){setAnalyticsLoading(true);try{setAnalytics(await call(`/analytics?days=${days}&page=${page}`));setAnalyticsError("")}catch(e){setAnalyticsError((e as Error).message)}finally{setAnalyticsLoading(false)}}
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("varejo-session") ?? "null",
      );
      if (
        !saved?.accessToken ||
        !saved.user?.roles?.includes("PLATFORM_ADMIN")
      ) {
        location.replace("/");
        return;
      }
      setSession(saved);
    } catch {
      localStorage.removeItem("varejo-session");
      location.replace("/");
    }
  }, []);
  useEffect(() => {
    if (session) {void load();void call("/analytics/exclude-current-ip",{}).catch(()=>undefined).finally(()=>loadAnalytics(30,1))}
  }, [session]);
  useEffect(()=>{
    if(!session)return;
    if(!("Notification" in window)){setNotificationPermission("unsupported");return}
    setNotificationPermission(Notification.permission);
    let active=true;
    const check=async()=>{
      try{
        const [trials,pendingPayouts,englishDownloads]=await Promise.all([call("/platform/trials") as Promise<any[]>,call("/platform/qr-payouts") as Promise<any[]>,call("/platform/library-downloads") as Promise<LibraryDownloads>]);
        if(!active)return;
        const previous=knownTrialIds.current;
        const current=new Set(trials.map(item=>item.tenantId));
        if(previous){
          const newTrials=trials.filter(item=>!previous.has(item.tenantId));
          if(Notification.permission==="granted"&&!hasPushNotifications())newTrials.forEach(item=>{const en=document.documentElement.lang==="en";new Notification(en?"New Venda+ registration":"Novo cadastro no Venda+",{body:`${item.name} · ${item.user?.email??(en?"no email":"sem e-mail")}`,tag:`trial-${item.tenantId}`})});
        }
        knownTrialIds.current=current;
        setItems(trials);
        const previousPayouts=knownPayoutIds.current,currentPayouts=new Set(pendingPayouts.map(item=>item.id));
        if(previousPayouts){
          const newSales=pendingPayouts.filter(item=>!previousPayouts.has(item.id));
          if(Notification.permission==="granted"&&!hasPushNotifications())newSales.forEach(item=>new Notification("Nova venda no Menu Digital",{body:`${item.company} · ${money(item.total)}`,tag:`qr-payout-${item.id}`}));
        }
        knownPayoutIds.current=currentPayouts;
        setPayouts(pendingPayouts);
        const previousDownloads=knownLibraryDownloads.current;
        if(previousDownloads!==null&&englishDownloads.summary.downloads>previousDownloads&&Notification.permission==="granted"&&!hasPushNotifications())new Notification("Novo download na biblioteca",{body:`${englishDownloads.summary.downloads-previousDownloads} novo(s) download(s) na biblioteca.`,tag:`library-download-${englishDownloads.summary.downloads}`});
        knownLibraryDownloads.current=englishDownloads.summary.downloads;
        setLibraryDownloads(englishDownloads);
      }catch{ /* a tela principal já apresenta erros de sessão e carregamento */ }
    };
    void check();
    const timer=window.setInterval(()=>void check(),30_000);
    return()=>{active=false;window.clearInterval(timer)};
  },[session]);
  async function enableMacNotifications(){
    if(!session)return;
    try{await enablePushNotifications(session.accessToken);setNotificationPermission("granted");setMessage("Notificações deste dispositivo ativadas para cadastros, vendas e downloads da biblioteca.");setError("")}catch(cause){setError((cause as Error).message)}
  }
  async function markPayoutPaid(id:string,mode:"STANDARD"|"EXPRESS"|"INSTANT"="STANDARD"){
    const reference=prompt("Referência do Pix já realizado (opcional). Esta ação apenas registra o repasse; não envia dinheiro.");
    if(reference===null)return;
    try{const result=await call(`/platform/qr-payouts/${id}/paid`,{reference,mode});setMessage(result.message??"Repasse marcado como pago.");await load()}catch(cause){setError((cause as Error).message)}
  }
  async function openLiveView(tenantId:string){
    const tab=window.open("about:blank","_blank");
    if(!tab){setError("O navegador bloqueou a nova aba. Autorize pop-ups para abrir a visualização.");return;}
    try{const preview=await call(`/platform/trials/${tenantId}/preview`,{});tab.sessionStorage.setItem("varejo-preview-session",JSON.stringify(preview));tab.location.replace("/");setMessage("Visualização administrativa aberta em outra aba.");}catch(cause){tab.close();setError((cause as Error).message);}
  }
  async function createUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = e.currentTarget,
      f = new FormData(target);
    try {
      await call("/platform/users", {
        name: f.get("name"),
        email: f.get("email"),
        password: f.get("password"),
      });
      target.reset();
      setShowUser(false);
      setMessage("Novo administrador criado com sucesso.");
      setError("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function openDetail(id: string) {
    try {
      const [data, logs] = await Promise.all([
        call(`/platform/trials/${id}`),
        call(`/platform/trials/${id}/audit`),
      ]);
      setDetail(data);
      setAudit(logs);
      setDetailMessage("");
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function refreshDetail(id: string) {
    const [data, logs] = await Promise.all([
      call(`/platform/trials/${id}`),
      call(`/platform/trials/${id}/audit`),
    ]);
    setDetail(data);
    setAudit(logs);
    await load();
  }
  async function updateClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      await call(`/platform/trials/${detail.tenantId}/update`, {
        name: f.get("name"),
        phone: f.get("phone"),
        city: f.get("city"),
        state: f.get("state"),
        segment: f.get("segment"),
      });
      await refreshDetail(detail.tenantId);
      setDetailMessage(`Informações de ${String(f.get("name"))} salvas com sucesso.`);
      setMessage("Cadastro atualizado com sucesso.");
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function savePixKey(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    try{await call(`/platform/trials/${detail.tenantId}/pix-key`,{pixKey:f.get("pixKey"),pixKeyType:f.get("pixKeyType")});await refreshDetail(detail.tenantId);setDetailMessage(`Chave Pix de ${detail.name} salva com sucesso.`);setError("")}catch(cause){setError((cause as Error).message)}
  }
  async function changeClientStatus(status: string) {
    if (!confirm(`Confirma a alteração da conta para ${status}?`)) return;
    try {
      await call(`/platform/trials/${detail.tenantId}/status`, { status });
      await refreshDetail(detail.tenantId);
      setMessage("Situação da conta atualizada.");
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function changeUser(userId: string, path: string, body: object) {
    try {
      await call(
        `/platform/trials/${detail.tenantId}/users/${userId}/${path}`,
        body,
      );
      await refreshDetail(detail.tenantId);
      setMessage("Usuário atualizado com sucesso.");
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function resetClientPassword(
    e: FormEvent<HTMLFormElement>,
    tenantId: string,
    userId: string,
  ) {
    e.preventDefault();
    const target = e.currentTarget,
      f = new FormData(target),
      newPassword = String(f.get("newPassword") ?? "");
    try {
      await call(`/platform/trials/${tenantId}/users/${userId}/password`, {
        newPassword,
      });
      await refreshDetail(tenantId);
      target.reset();
      setMessage(
        "Senha provisória definida. Oriente o usuário a alterá-la depois de entrar.",
      );
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  function goHome() {
    localStorage.removeItem("varejo-session");
    location.href = "/";
  }
  const list = items.filter((x) =>
    `${x.name} ${x.document} ${x.user?.email ?? ""}`
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  if (!session)
    return (
      <div className="management">
        <p>Carregando monitor...</p>
      </div>
    );
  return (
    <div className="management">
      <header className="admin-header">
        <div>
          <small>ADMINISTRAÇÃO DA PLATAFORMA</small>
          <h1>Monitor de clientes</h1>
        </div>
        <div className="admin-identity">
          <div>
            <strong>{session.user.name}</strong>
            <small>{session.user.email}</small>
          </div>
          <button onClick={() => setShowUser((v) => !v)}>Novo usuário</button>
          <button className="secondary" onClick={()=>void enableMacNotifications()}>{notificationPermission==="granted"?"Notificações ativadas":"Ativar notificações no celular"}</button>
          <button className="secondary" onClick={()=>document.getElementById("visitas")?.scrollIntoView({behavior:"smooth"})}>Visitas</button>
          <button className="secondary" onClick={goHome}>
            Tela inicial
          </button>
        </div>
      </header>
      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}
      {showUser && (
        <form className="admin-user-form" onSubmit={createUser}>
          <h2>Novo administrador</h2>
          <label>
            Nome
            <input name="name" minLength={2} required />
          </label>
          <label>
            E-mail
            <input name="email" type="email" required />
          </label>
          <label>
            Senha provisória
            <input name="password" type="password" minLength={12} required />
            <small>Mínimo de 12 caracteres.</small>
          </label>
          <div>
            <button type="submit">Criar usuário</button>
            <button
              type="button"
              className="secondary"
              onClick={() => setShowUser(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      <section className="survey-admin" id="repasses-pix">
        <div className="survey-admin-title"><div><small>FINANCEIRO · MENU DIGITAL POR QRCODE</small><h2>Repasses Pix pendentes</h2><p>{payouts.length} venda(s) aguardando seu Pix. Padrão: 7% até 10h do dia seguinte. Expresso: 10%, no mesmo dia e em até duas horas. Resgates instantâneos: 12%, pagos na hora.</p></div><button className="secondary" onClick={()=>void load()}>Atualizar</button></div>
        <div className="analytics-table-card"><div className="analytics-table"><table><thead><tr><th>Cliente</th><th>Chave Pix</th><th>Venda</th><th>Comissão</th><th>Enviar</th><th></th></tr></thead><tbody>{payouts.map(payout=><tr key={payout.id}><td><strong>{payout.company}</strong><small>{payout.phone||"—"} · compra: {payout.buyerName}</small></td><td>{payout.pixKey?<><code>{payout.pixKey}</code><small>{payout.pixKeyType||"Tipo não informado"}</small></>:<strong className="error-text">Chave não cadastrada</strong>}</td><td>{money(payout.total)}</td><td>{money(payout.commission)}<small>{Math.round((payout.commissionRate??.07)*100)}%</small></td><td><strong>{money(payout.amount)}</strong></td><td><button disabled={!payout.pixKey} onClick={()=>void markPayoutPaid(payout.id)}>Marcar pago 7%</button>{payout.expressEligible&&<button className="secondary" disabled={!payout.pixKey} onClick={()=>void markPayoutPaid(payout.id,"EXPRESS")}>Marcar expresso 10%</button>}<button className="secondary" disabled={!payout.pixKey} onClick={()=>void markPayoutPaid(payout.id,"INSTANT")}>Marcar instantâneo 12%</button></td></tr>)}</tbody></table>{!payouts.length&&<p className="analytics-empty">Nenhum repasse Pix pendente.</p>}</div></div>
      </section>
      <section className="survey-admin" id="downloads-biblioteca">
        <div className="survey-admin-title"><div><small>BIBLIOTECA DIGITAL · TODOS OS LIVROS</small><h2>Downloads monitorados</h2><p>Acompanhe o e-mail informado, o livro, o formato e o último download de cada liberação. Dispositivos com notificações ativadas recebem um aviso a cada download.</p></div><button className="secondary" onClick={()=>void load()}>Atualizar</button></div>
        <div className="analytics-metrics"><article><small>DOWNLOADS</small><strong>{libraryDownloads?.summary.downloads??0}</strong></article><article><small>LEITORES</small><strong>{libraryDownloads?.summary.readers??0}</strong></article><article><small>ÚLTIMO DOWNLOAD</small><strong>{libraryDownloads?.summary.lastDownloadedAt?new Date(libraryDownloads.summary.lastDownloadedAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—"}</strong></article></div>
        <div className="analytics-table-card"><div className="analytics-table"><table><thead><tr><th>E-mail informado</th><th>Livro</th><th>Idioma</th><th>Formato</th><th>Downloads</th><th>Último download</th></tr></thead><tbody>{libraryDownloads?.items.slice((libraryPage-1)*30,libraryPage*30).map(item=><tr key={item.id}><td>{item.email || "Não informado"}</td><td><strong>{item.title}</strong></td><td>{item.language==="en"?"Inglês":item.language==="pt-BR"?"Português":"Não disponível"}</td><td>{item.format}</td><td>{item.downloads}</td><td>{item.downloadedAt?new Date(item.downloadedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Ainda não baixado"}</td></tr>)}</tbody></table>{!libraryDownloads?.items.length&&<p className="analytics-empty">Ainda não há downloads registrados.</p>}</div>{(libraryDownloads?.items.length??0)>30&&<div className="analytics-pagination"><button className="secondary" disabled={libraryPage<=1} onClick={()=>setLibraryPage(page=>page-1)}>Anterior</button><span>Página {libraryPage} de {Math.ceil((libraryDownloads?.items.length??0)/30)}</span><button className="secondary" disabled={libraryPage*30 >= (libraryDownloads?.items.length??0)} onClick={()=>setLibraryPage(page=>page+1)}>Próxima</button></div>}</div>
        <div className="analytics-table-card"><h3>Detalhes dos downloads recentes</h3><p>Os dados de acesso aparecem para os downloads registrados após esta atualização. A cidade depende das informações disponíveis na conexão.</p><div className="analytics-table"><table><thead><tr><th>Data</th><th>E-mail informado</th><th>Livro</th><th>Idioma</th><th>Formato</th><th>Cidade</th><th>Navegador</th><th>IP</th></tr></thead><tbody>{libraryDownloads?.events?.map(event=><tr key={event.id}><td>{new Date(event.downloadedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</td><td>{event.email || "Não informado"}</td><td>{event.title}</td><td>{event.language==="en"?"Inglês":event.language==="pt-BR"?"Português":"Não disponível"}</td><td>{event.format}</td><td>{event.city??"Não disponível"}</td><td>{event.browser??"Não disponível"}</td><td>{event.ipAddress??"Não disponível"}</td></tr>)}</tbody></table>{!libraryDownloads?.events?.length&&<p className="analytics-empty">Os próximos downloads aparecerão aqui.</p>}</div></div>
      </section>
      <section className="analytics-admin" id="visitas">
        {analyticsError&&<div className="error">Não foi possível carregar as visitas: {analyticsError}</div>}
        <div className="analytics-title"><div><small>INTELIGÊNCIA DE ACESSO</small><h2>Painel de visitantes</h2><p>Visitas à página pública e ao cadastro · horário de Brasília.</p></div><div><select value={analyticsDays} onChange={e=>{const days=Number(e.target.value);setAnalyticsDays(days);void loadAnalytics(days,1)}}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option><option value={365}>Último ano</option></select><button className="secondary" disabled={analyticsLoading} onClick={()=>void loadAnalytics(analyticsDays,analytics?.pagination.page??1)}>{analyticsLoading?"Atualizando...":"Atualizar"}</button></div></div>
        <div className="analytics-metrics"><article><small>VISITAS NO PERÍODO</small><strong>{analytics?.summary.total??0}</strong></article><article><small>VISITANTES ÚNICOS</small><strong>{analytics?.summary.uniqueVisitors??0}</strong></article><article><small>VISITAS HOJE</small><strong>{analytics?.summary.today??0}</strong></article></div>
        <div className="analytics-chart"><h3>Volume diário</h3><div>{analytics?.daily.length?analytics.daily.map(item=>{const max=Math.max(...analytics.daily.map(day=>day.visits),1);return <span key={item.day} title={`${item.day}: ${item.visits} visita(s)`}><i style={{height:`${Math.max(8,item.visits/max*100)}%`}}></i><small>{item.day.slice(5).replace("-","/")}</small></span>}):<p>Nenhuma visita registrada no período.</p>}</div></div>
        <div className="analytics-table-card"><div><h3>Acessos recentes</h3><p>{analytics?.pagination.total??0} visitante(s) no período · uma linha por IP</p></div><div className="analytics-table"><table><thead><tr><th>Último acesso</th><th>IP</th><th>Dispositivo</th><th>Páginas acessadas</th><th>Localidade aproximada</th><th>Origem</th></tr></thead><tbody>{analytics?.visits.map(visit=>{const location=[visit.city,visit.region,visit.country,visit.timezone].filter(Boolean).join(" · ");return <tr key={visit.id}><td>{new Date(visit.visitedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</td><td><code>{visit.ipAddress||"—"}</code></td><td>{visit.device||visit.platform||"—"}<small>{[visit.browser,visit.operatingSystem,visit.language].filter(Boolean).join(" · ")}</small></td><td className="analytics-paths">{visit.paths.length?visit.paths.join("; "):visit.path.split("?")[0]}<small>{visit.pageViews} acesso(s) contabilizado(s)</small></td><td>{location||"Não informada"}</td><td className="analytics-referrer">{visit.referrer||"Acesso direto"}</td></tr>})}</tbody></table>{!analytics?.visits.length&&<p className="analytics-empty">Nenhum acesso encontrado.</p>}</div>
        {analytics&&<div className="analytics-pagination"><button className="secondary" disabled={analyticsLoading||analytics.pagination.page<=1} onClick={()=>void loadAnalytics(analyticsDays,analytics.pagination.page-1)}>Anterior</button><span>Página {analytics.pagination.page} de {analytics.pagination.totalPages}</span><button className="secondary" disabled={analyticsLoading||analytics.pagination.page>=analytics.pagination.totalPages} onClick={()=>void loadAnalytics(analyticsDays,analytics.pagination.page+1)}>Próxima</button></div>}</div>
        <p className="analytics-privacy">🔒 IP e dados técnicos são de acesso exclusivo da administração e devem ser usados somente para segurança e análise, com retenção limitada.</p>
      </section>
      <section className="survey-admin admin-form-responses" id="respostas">
        {surveyError&&<div className="error">Não foi possível carregar as respostas: {surveyError}</div>}
        <div className="survey-admin-title"><div><small>PESQUISA DE NECESSIDADES</small><h2>Respostas do questionário</h2><p>{surveys.length} resposta(s) recebida(s), da mais recente para a mais antiga.</p></div><button className="secondary" onClick={()=>void load()}>Atualizar respostas</button></div>
        <div className="survey-response-list">{surveys.map(response=><details key={response.id}><summary><div><strong>{response.name} · {response.company}</strong><span>{response.contact}</span></div><small>{new Date(response.submittedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small></summary><div className="survey-response-data"><span><small>Contato</small><b>{response.contact}</b></span><span><small>Idioma</small><b>{response.language?.toUpperCase()||"—"}</b></span><span><small>IP</small><b>{response.ipAddress||"—"}</b></span>{Object.entries(response.answers).map(([key,values])=><span key={key}><small>{surveyAnswerLabel(key)}</small><b>{Array.isArray(values)&&values.length?values.join(", "):"Não respondeu"}</b></span>)}</div></details>)}{!surveys.length&&<p className="analytics-empty">As novas respostas aparecerão aqui automaticamente.</p>}</div>
      </section>
      <div className="cash-summary admin-client-summary">
        <article>
          <span>Total</span>
          <strong>{items.length}</strong>
        </article>
        <article>
          <span>Cadastros ativos</span>
          <strong>{items.filter((x) => x.status === "ACTIVE").length}</strong>
        </article>
        <article>
          <span>Aguardando aprovação</span>
          <strong>{items.filter((x) => x.status === "PENDING").length}</strong>
        </article>
      </div>
      <div className="toolbar admin-client-toolbar">
        <input
          placeholder="Buscar cliente"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <span>{users.length} administrador(es) da plataforma</span>
      </div>
      <div className="trial-cards admin-client-list">
        {list.map((t) => (
          <article key={t.tenantId}>
            {t.logoDataUrl ? (
              <img className="client-logo" src={t.logoDataUrl} alt="" />
            ) : (
              <strong>{t.name}</strong>
            )}
            <b className={`status ${t.status.toLowerCase()}`}>{t.status}</b>
            <p>
              {t.name}
              <br />
              {t.user?.email}
              <br />
              {t.phone}
            </p>
            <small>{t.status === "ACTIVE" ? "Cadastro ativo · acesso gratuito" : `Situação: ${t.status}`}</small>
            <button
              className="secondary"
              onClick={() => openDetail(t.tenantId)}
            >
              Gerenciar cliente
            </button>
          </article>
        ))}
      </div>
      {detail && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <section className="client-detail">
            <header>
              <div>
                <small>CADASTRO DO CLIENTE</small>
                <h2>{detail.name}</h2>
              </div>
              <button className="secondary" onClick={() => setDetail(null)}>
                Fechar
              </button>
            </header>
            {detailMessage&&<div className="client-save-confirmation" role="status">✓ {detailMessage}</div>}
            <div className="client-data">
              <div>
                <small>CNPJ</small>
                <strong>{detail.document || "—"}</strong>
              </div>
              <div>
                <small>Telefone</small>
                <strong>{detail.phone || "—"}</strong>
              </div>
              <div>
                <small>Cidade/UF</small>
                <strong>
                  {detail.city || "—"} · {detail.state || "—"}
                </strong>
              </div>
              <div>
                <small>Segmento</small>
                <strong>{segmentName(detail.segment)}</strong>
              </div>
              <div>
                <small>Status</small>
                <strong>{detail.status}</strong>
              </div>
              <div>
                <small>Limites do cadastro</small>
                <strong>
                  {detail.limits?.users ?? "—"} usuários ·{" "}
                  {detail.limits?.branches ?? "—"} filial
                </strong>
              </div>
            </div>
            <h3>Editar empresa</h3>
            <form className="client-edit-form" onSubmit={updateClient}>
              <label>
                Nome da empresa
                <input
                  name="name"
                  defaultValue={detail.name}
                  minLength={2}
                  required
                />
              </label>
              <label>
                Telefone
                <input
                  name="phone"
                  defaultValue={detail.phone}
                  minLength={10}
                  required
                />
              </label>
              <label>
                Cidade
                <input
                  name="city"
                  defaultValue={detail.city}
                  minLength={2}
                  required
                />
              </label>
              <label>
                Estado
                <select name="state" defaultValue={detail.state}>
                  <option value="SP">SP</option>
                  <option value="RJ">RJ</option>
                </select>
              </label>
              <label>
                Segmento
                <select name="segment" defaultValue={detail.segment}>
                  <option value="RESTAURANT">Restaurante</option>
                  <option value="PIZZERIA">Pizzaria</option>
                  <option value="WINERY">Adega</option>
                  <option value="RETAIL">Loja</option>
                  <option value="PAINT_STORE">Loja de tintas</option>
                  <option value="APPAREL_CUSTOMIZATION">Confecção e personalizados</option>
                  <option value="TRANSPORTATION">Transportadora</option>
                  <option value="WORKSHOP">Oficina mecânica</option>
                  <option value="QR_SALES">Menu Digital por QRCode</option>
                </select>
              </label>
              <button>Salvar alterações</button>
            </form>
            <><h3>Repasse Pix</h3><form className="client-edit-form" onSubmit={savePixKey}><label>Tipo da chave Pix<select name="pixKeyType" defaultValue={detail.pixKeyType||"CPF/CNPJ"}><option>CPF/CNPJ</option><option>E-mail</option><option>Telefone</option><option>Chave aleatória</option></select></label><label>Chave Pix do cliente<input name="pixKey" defaultValue={detail.pixKey||""} placeholder="Informe a chave para os repasses" required/></label><button>Salvar chave Pix</button></form></>
            <h3>Controle da conta</h3>
            <div className="account-controls">
              <button className="secondary" onClick={() => openLiveView(detail.tenantId)}>Ver sistema ao vivo</button>
              <button onClick={() => changeClientStatus("ACTIVE")}>
                Ativar conta
              </button>
              <button
                className="danger"
                onClick={() => changeClientStatus("SUSPENDED")}
              >
                Suspender acesso
              </button>
            </div>
            <h3>Filiais</h3>
            <div className="detail-list">
              {detail.branches?.map((branch: any) => (
                <article key={branch.id}>
                  <strong>{branch.name}</strong>
                  <span>
                    {branch.state} · IE:{" "}
                    {branch.stateRegistration || "não informada"} · Município
                    IBGE: {branch.cityCode || "não informado"}
                  </span>
                </article>
              ))}
            </div>
            <h3>Usuários da empresa</h3>
            <div className="detail-list">
              {detail.users?.map((user: any) => (
                <article key={user.id}>
                  <div>
                    <strong>{user.name}</strong>
                    <span>
                      {user.access ?? user.email} · {user.roles?.join(", ")} ·{" "}
                      {user.status}
                    </span>
                    <div className="admin-user-controls">
                      <select
                        aria-label="Perfil do usuário"
                        value={user.roles?.[0] ?? "CASHIER"}
                        onChange={(e) =>
                          changeUser(user.id, "role", { role: e.target.value })
                        }
                      >
                        <option value="ADMIN">Administrador</option>
                        <option value="MANAGER">Gerente</option>
                        <option value="SELLER">Vendedor</option>
                        <option value="CASHIER">Caixa</option>
                        <option value="STOCK">Estoque</option>
                      </select>
                      <button
                        className={user.status === "BLOCKED" ? "" : "danger"}
                        onClick={() =>
                          changeUser(user.id, "status", {
                            status:
                              user.status === "BLOCKED" ? "ACTIVE" : "BLOCKED",
                          })
                        }
                      >
                        {user.status === "BLOCKED" ? "Desbloquear" : "Bloquear"}
                      </button>
                    </div>
                  </div>
                  <form
                    onSubmit={(e) =>
                      resetClientPassword(e, detail.tenantId, user.id)
                    }
                  >
                    <input
                      name="newPassword"
                      type="password"
                      minLength={12}
                      placeholder="Nova senha provisória"
                      required
                    />
                    <button>Trocar senha</button>
                  </form>
                </article>
              ))}
            </div>
            <details className="client-audit">
              <summary>Histórico administrativo</summary>
              <div className="audit-list">
              {audit.length === 0 ? (
                <p>Nenhuma alteração administrativa registrada ainda.</p>
              ) : (
                audit.map((log) => (
                  <article key={log.id}>
                    <strong>{auditLabel(log.action)}</strong>
                    <span>
                      {date(log.createdAt)} · {log.resource}
                      {log.resourceId ? ` · ${log.resourceId}` : ""}
                    </span>
                  </article>
                ))
              )}
              </div>
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
const date = (value?: string) =>
  value ? new Date(value).toLocaleString("pt-BR") : "—";
const segmentName = (value?: string) =>
  ({ RESTAURANT: "Restaurante", PIZZERIA: "Pizzaria", WINERY: "Adega", RETAIL: "Loja", PAINT_STORE: "Loja de tintas", APPAREL_CUSTOMIZATION: "Confecção e personalizados", TRANSPORTATION: "Transportadora", WORKSHOP: "Oficina mecânica", QR_SALES: "Menu Digital por QRCode" })[
    value ?? ""
  ] ??
  value ??
  "—";
const auditLabel = (action: string) =>
  ({
    TENANT_UPDATED: "Cadastro da empresa alterado",
    TENANT_STATUS_CHANGED: "Situação da conta alterada",
    PASSWORD_RESET: "Senha provisória redefinida",
    USER_STATUS_CHANGED: "Situação do usuário alterada",
    USER_ROLE_CHANGED: "Perfil do usuário alterado",
    TRIAL_EXTENDED: "Acesso gratuito atualizado",
    TRIAL_APPROVED: "Cadastro ativado",
  })[action] ?? action;
const surveyAnswerLabels:Record<string,string>={priority:"Principais prioridades",problem:"Principal problema",manual:"Controles manuais atuais",users:"Quantidade de usuários",branches:"Unidades ou filiais",dashboard:"Informações desejadas no painel",mobile:"Importância do acesso móvel",automation:"Automações desejadas",support:"Suporte preferido",reason:"Motivo para trocar de sistema",budget:"Valor mensal considerado adequado",essential:"Função indispensável"};
const surveyAnswerLabel=(key:string)=>surveyAnswerLabels[key]??key;
