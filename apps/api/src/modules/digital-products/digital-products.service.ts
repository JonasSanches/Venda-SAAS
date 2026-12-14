import { BadGatewayException, BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@varejo/database";
import { createReadStream, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { DIGITAL_PRODUCTS, DigitalFormat, digitalCurrency, digitalPrice, digitalPrices } from "./digital-catalog";
import { PushNotificationsService } from "../push-notifications/push-notifications.service";

const PLATFORM_TENANT_ID = "10000000-0000-4000-8000-000000000001";

@Injectable()
export class DigitalProductsService{
  constructor(private readonly push: PushNotificationsService) {}
  private token(){const value=process.env.MERCADO_PAGO_ACCESS_TOKEN;if(!value)throw new BadRequestException("Pagamento temporariamente indisponível");return value}
  private directory(){return process.env.DIGITAL_PRODUCTS_DIR??"/app/storage/digital-products"}
  private file(product:{pdfFile:string;kindleFile:string},format:DigitalFormat){return resolve(this.directory(),format==="PDF"?"pdf":"kindle",format==="PDF"?product.pdfFile:product.kindleFile)}
  catalog(){return DIGITAL_PRODUCTS.map(product=>{const{pdfFile,kindleFile,prices:_,...publicProduct}=product;const prices=digitalPrices(product);const stripeReady=digitalCurrency(product)!=="USD"||Boolean(process.env.STRIPE_SECRET_KEY);const canDownload=(format:DigitalFormat)=>prices[format]===0||stripeReady;return{...publicProduct,currency:digitalCurrency(product),cover:`/pdf-covers/${product.slug}.png`,preview:`/pdf-previews/${product.slug}.jpg`,previewPages:[1,2,3].map(page=>`/pdf-previews/pages/${product.slug}-${page}.jpg`),prices,available:{PDF:canDownload("PDF")&&existsSync(this.file({pdfFile,kindleFile},"PDF")),KINDLE:canDownload("KINDLE")&&existsSync(this.file({pdfFile,kindleFile},"KINDLE"))}}})}
  private product(slug:string){const product=DIGITAL_PRODUCTS.find(item=>item.slug===slug);if(!product)throw new NotFoundException("Livro não encontrado");return product}
  private async notifyPlatformSale(product:ReturnType<DigitalProductsService["product"]>,purchase:{id:string;format:string;amount:{toString():string}|number},currency:"BRL"|"USD"){
    const administrators=await prisma.user.findMany({where:{tenantId:PLATFORM_TENANT_ID,status:"ACTIVE",roles:{some:{role:{name:"PLATFORM_ADMIN"}}}},select:{id:true}});
    const amount=Number(purchase.amount).toLocaleString(currency==="USD"?"en-US":"pt-BR",{style:"currency",currency});
    await this.push.sendToUsers(administrators.map(administrator=>administrator.id),{title:"Nova venda na Biblioteca",body:`${product.title} · ${purchase.format} · ${amount}`,url:"/admin",tag:`digital-sale-${purchase.id}`});
  }
  async checkout(slug:string,format:DigitalFormat,email:string){
    const product=this.product(slug);if(!existsSync(this.file(product,format)))throw new BadRequestException("Esta edição ainda está sendo preparada para venda");
    const amount=digitalPrice(product,format),currency=digitalCurrency(product),externalReference=`digital-${randomUUID()}`,downloadToken=randomUUID(),base=(process.env.PUBLIC_APP_URL??"https://www.vendamais-app.com").replace(/\/$/,"");
    const purchase=await prisma.digitalPurchase.create({data:{externalReference,downloadToken,productSlug:slug,format,email:email.toLowerCase(),amount,status:amount===0?"APPROVED":"PENDING",paidAt:amount===0?new Date():undefined}});
    const callback=`${base}/biblioteca?compra=${purchase.id}&token=${downloadToken}`;
    if(amount===0)return{checkoutUrl:callback,purchaseId:purchase.id,downloadToken};
    if(currency==="USD")return this.stripeCheckout({product,format,email,amount,externalReference,downloadToken,base,callback,purchaseId:purchase.id});
    const response=await fetch("https://api.mercadopago.com/checkout/preferences",{method:"POST",headers:{Authorization:`Bearer ${this.token()}`,"Content-Type":"application/json","X-Idempotency-Key":externalReference},body:JSON.stringify({items:[{id:`livro-${slug}-${format.toLowerCase()}`,title:`${product.title} — ${format==="PDF"?"PDF":"Kindle (EPUB)"}`,description:"Livro digital com liberação após a confirmação do pagamento",quantity:1,currency_id:"BRL",unit_price:amount}],payer:{email},external_reference:externalReference,notification_url:`${base}/api/digital-products/webhook`,back_urls:{success:`${callback}&resultado=sucesso`,pending:`${callback}&resultado=pendente`,failure:`${callback}&resultado=falha`},auto_return:"approved",payment_methods:{installments:1},statement_descriptor:"OMEGA LIVROS"})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){await prisma.digitalPurchase.update({where:{id:purchase.id},data:{status:"ERROR"}});throw new BadGatewayException(data?.message??"Mercado Pago não iniciou o pagamento")}
    const checkoutUrl=process.env.MERCADO_PAGO_SANDBOX==="true"?data.sandbox_init_point:data.init_point;if(!checkoutUrl)throw new BadGatewayException("Mercado Pago não retornou o endereço de pagamento");
    await prisma.digitalPurchase.update({where:{id:purchase.id},data:{preferenceId:data.id,checkoutUrl}});return{checkoutUrl,purchaseId:purchase.id,downloadToken};
  }
  private async stripeCheckout(input:{product:ReturnType<DigitalProductsService["product"]>;format:DigitalFormat;email:string;amount:number;externalReference:string;downloadToken:string;base:string;callback:string;purchaseId:string}){
    const key=process.env.STRIPE_SECRET_KEY;if(!key){await prisma.digitalPurchase.update({where:{id:input.purchaseId},data:{status:"ERROR"}});throw new BadRequestException("Pagamento em dólar ainda não foi configurado")}
    const form=new URLSearchParams({mode:"payment",success_url:`${input.callback}&stripe_session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${input.callback}&resultado=cancelado`,customer_email:input.email,"line_items[0][price_data][currency]":"usd","line_items[0][price_data][product_data][name]":`${input.product.title} — ${input.format==="PDF"?"PDF":"Kindle (EPUB)"}`,"line_items[0][price_data][product_data][description]":"Digital book - English edition","line_items[0][price_data][unit_amount]":String(Math.round(input.amount*100)),"line_items[0][quantity]":"1","metadata[external_reference]":input.externalReference,"metadata[purchase_id]":input.purchaseId});
    const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/x-www-form-urlencoded"},body:form.toString()});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data?.url){await prisma.digitalPurchase.update({where:{id:input.purchaseId},data:{status:"ERROR"}});throw new BadGatewayException(data?.error?.message??"Stripe não iniciou o pagamento")}
    await prisma.digitalPurchase.update({where:{id:input.purchaseId},data:{preferenceId:String(data.id),checkoutUrl:String(data.url)}});return{checkoutUrl:data.url,purchaseId:input.purchaseId,downloadToken:input.downloadToken};
  }
  private async refreshStripePurchase(purchase:{id:string;preferenceId:string|null;paidAt:Date|null},product:ReturnType<DigitalProductsService["product"]>){
    if(digitalCurrency(product)!=="USD"||!purchase.preferenceId||!process.env.STRIPE_SECRET_KEY)return;
    const response=await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(purchase.preferenceId)}`,{headers:{Authorization:`Bearer ${process.env.STRIPE_SECRET_KEY}`}});if(!response.ok)return;
    const session=await response.json();const approved=session.payment_status==="paid";const terminal=session.status==="expired"||session.status==="complete";
    if(approved||terminal){
      const updated=await prisma.digitalPurchase.update({where:{id:purchase.id},data:{providerPaymentId:session.payment_intent?String(session.payment_intent):undefined,status:approved?"APPROVED":session.status==="expired"?"EXPIRED":"PENDING",paidAt:approved?(purchase.paidAt??new Date()):purchase.paidAt}});
      if(approved&&!purchase.paidAt)await this.notifyPlatformSale(product,updated,digitalCurrency(product));
    }
  }
  async webhook(paymentId:string){
    if(!paymentId)return{received:true};
    const response=await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,{headers:{Authorization:`Bearer ${this.token()}`}});if(!response.ok)throw new BadGatewayException("Não foi possível validar o pagamento");
    const data=await response.json(),externalReference=String(data.external_reference??"");
    const purchase=await prisma.digitalPurchase.findUnique({where:{externalReference}});if(!purchase)return{received:true};
    if(Number(data.transaction_amount)!==Number(purchase.amount))throw new BadRequestException("Valor do pagamento não confere");
    const approved=data.status==="approved";
    const updated=await prisma.digitalPurchase.update({where:{id:purchase.id},data:{providerPaymentId:String(data.id??""),status:String(data.status??"pending").toUpperCase(),paidAt:approved?new Date(data.date_approved??Date.now()):purchase.paidAt}});
    if(approved&&purchase.status!=="APPROVED")await this.notifyPlatformSale(this.product(purchase.productSlug),updated,digitalCurrency(this.product(purchase.productSlug)));
    return{received:true};
  }
  async status(id:string,token:string){let purchase=await prisma.digitalPurchase.findUnique({where:{id}});if(!purchase||purchase.downloadToken!==token)throw new NotFoundException("Compra não encontrada");const product=this.product(purchase.productSlug);await this.refreshStripePurchase(purchase,product);purchase=await prisma.digitalPurchase.findUniqueOrThrow({where:{id}});return{id:purchase.id,status:purchase.status,title:product.title,format:purchase.format,downloadUrl:purchase.status==="APPROVED"?`/api/digital-products/purchases/${purchase.id}/download?token=${encodeURIComponent(token)}`:undefined}}
  async download(id:string,token:string,metadata:{ipAddress?:string;city?:string;browser?:string}={}){
    const purchase=await prisma.digitalPurchase.findUnique({where:{id}});if(!purchase||purchase.downloadToken!==token)throw new NotFoundException("Download não encontrado");if(purchase.status!=="APPROVED")throw new ForbiddenException("Pagamento ainda não aprovado");
    const product=this.product(purchase.productSlug),file=this.file(product,purchase.format as DigitalFormat);if(!existsSync(file))throw new NotFoundException("Arquivo temporariamente indisponível");
    const updated=await prisma.digitalPurchase.update({where:{id},data:{downloadCount:{increment:1},lastDownloadedAt:new Date()}});
    await this.recordDownload(updated.id,metadata);
    await this.notifyDownload(product.title,purchase.format,`${updated.id}-${updated.downloadCount}`);
    return{stream:createReadStream(file),name:purchase.format==="PDF"?product.pdfFile:product.kindleFile,type:purchase.format==="PDF"?"application/pdf":"application/epub+zip"};
  }
  async englishFreeDownloads(){
    const products=DIGITAL_PRODUCTS;
    const purchases=await prisma.digitalPurchase.findMany({where:{status:"APPROVED",downloadCount:{gt:0}},orderBy:{lastDownloadedAt:"desc"},select:{id:true,email:true,productSlug:true,format:true,downloadCount:true,lastDownloadedAt:true,createdAt:true}});
    const events=await prisma.digitalDownloadEvent.findMany({orderBy:{downloadedAt:"desc"},take:100,include:{purchase:{select:{productSlug:true,format:true,email:true}}}});
    const productBySlug=new Map(products.map(product=>[product.slug,product]));
    const downloads=purchases.reduce((total,purchase)=>total+purchase.downloadCount,0);
    return{summary:{downloads,readers:new Set(purchases.map(purchase=>purchase.email.trim().toLowerCase())).size,lastDownloadedAt:purchases.find(purchase=>purchase.lastDownloadedAt)?.lastDownloadedAt??null},items:purchases.map(purchase=>({id:purchase.id,email:purchase.email,title:productBySlug.get(purchase.productSlug)?.title??purchase.productSlug,language:productBySlug.has(purchase.productSlug)?(productBySlug.get(purchase.productSlug)?.language??"pt-BR"):null,format:purchase.format,downloads:purchase.downloadCount,downloadedAt:purchase.lastDownloadedAt,createdAt:purchase.createdAt})),events:events.map(event=>({id:event.id,email:event.purchase.email,title:productBySlug.get(event.purchase.productSlug)?.title??event.purchase.productSlug,language:productBySlug.has(event.purchase.productSlug)?(productBySlug.get(event.purchase.productSlug)?.language??"pt-BR"):null,format:event.purchase.format,downloadedAt:event.downloadedAt,city:event.city,browser:event.browser,ipAddress:event.ipAddress}))};
  }
  private async recordDownload(purchaseId:string,metadata:{ipAddress?:string;city?:string;browser?:string}){
    try { await prisma.digitalDownloadEvent.create({data:{purchaseId,...metadata}}); }
    catch(error) { console.error("Falha ao registrar dados do download",error); }
  }
  private async notifyDownload(title:string,format:string,id:string){
    try{const administrators=await prisma.user.findMany({where:{tenantId:PLATFORM_TENANT_ID,status:"ACTIVE",roles:{some:{role:{name:"PLATFORM_ADMIN"}}}},select:{id:true}});await this.push.sendToUsers(administrators.map(administrator=>administrator.id),{title:"Novo download na biblioteca",body:`${title} · ${format}`,url:"/admin",tag:`library-download-${id}`})}catch(error){console.error("Falha ao enviar aviso de download",error)}
  }
  async memberDownload(slug:string,format:string,email:string,metadata:{ipAddress?:string;city?:string;browser?:string}={}){
    if(format!=="PDF"&&format!=="KINDLE")throw new NotFoundException("Formato não encontrado");
    const product=this.product(slug),file=this.file(product,format);
    if(!existsSync(file))throw new NotFoundException("Esta edição ainda está sendo preparada para a área de membros");
    const id=randomUUID();await prisma.digitalPurchase.create({data:{id,externalReference:`member-download-${id}`,downloadToken:randomUUID(),productSlug:slug,format,email:email.trim().toLowerCase(),amount:0,status:"APPROVED",downloadCount:1,lastDownloadedAt:new Date()}});
    await this.recordDownload(id,metadata);
    await this.notifyDownload(product.title,format,id);
    return{stream:createReadStream(file),name:format==="PDF"?product.pdfFile:product.kindleFile,type:format==="PDF"?"application/pdf":"application/epub+zip"};
  }
}
