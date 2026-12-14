// Run only inside the API container; this creates fictitious data for the named demo tenant.
const { prisma } = require('/app/packages/database');

async function main() {
  const tenant = await prisma.tenant.findFirst({ where: { document: 'DEMO-VENDAMAIS-2026', name: 'Venda+ Demonstração', segment: 'PIZZERIA' }, select: { id: true } });
  if (!tenant) throw new Error('Empresa de demonstração de pizzaria não encontrada');
  const tenantId = tenant.id;
  const result = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('seed-demo-pizzeria'), hashtext(${tenantId}))`;
    const existing = await Promise.all([tx.pizzaProduct.count({where:{tenantId}}),tx.pizzaOrder.count({where:{tenantId}}),tx.pizzaSize.count({where:{tenantId}})]);
    if (existing.some(Boolean)) throw new Error('Já existem dados de pizzaria: a carga foi interrompida sem alterações');
    const module = await tx.tenantModule.findUnique({where:{tenantId_module:{tenantId,module:'PIZZERIA'}}});
    if (!module?.enabled) throw new Error('O módulo de pizzaria não está ativo na demonstração');
    const settings = await tx.pizzaSettings.findUnique({where:{tenantId}});
    if (settings && settings.pricingRule !== 'HIGHEST_PRICE') throw new Error('A regra existente é diferente; nenhuma alteração foi feita');
    if (!settings) await tx.pizzaSettings.create({data:{tenantId,pricingRule:'HIGHEST_PRICE'}});
    const sizes = await Promise.all([{name:'Individual',maxFlavors:1,serves:1},{name:'Média',maxFlavors:2,serves:2},{name:'Grande',maxFlavors:2,serves:4}].map(data=>tx.pizzaSize.create({data:{tenantId,...data}})));
    const flavors = await Promise.all(['Muçarela','Calabresa','Frango com catupiry','Marguerita','Portuguesa','Chocolate'].map(name=>tx.pizzaFlavor.create({data:{tenantId,name}})));
    const doughs = await Promise.all(['Tradicional','Massa fina'].map(name=>tx.pizzaDough.create({data:{tenantId,name}})));
    const crusts = await Promise.all(['Catupiry','Cheddar'].map(name=>tx.pizzaCrust.create({data:{tenantId,name}})));
    const modifiers = await Promise.all([{name:'Queijo extra',kind:'ADDITION',price:6},{name:'Bacon',kind:'ADDITION',price:7},{name:'Cebola',kind:'REMOVAL',price:0}].map(data=>tx.pizzaModifier.create({data:{tenantId,...data}})));
    for(const dough of doughs) for(const size of sizes) await tx.pizzaDoughSize.create({data:{tenantId,doughId:dough.id,sizeId:size.id,price:0}});
    for(const crust of crusts) for(const size of sizes) await tx.pizzaCrustSize.create({data:{tenantId,crustId:crust.id,sizeId:size.id,price:8}});
    const prices=[{sku:'DEMO-PIZ-001',name:'Pizza Tradicional',base:[29,44,59],flavorIds:[0,1,3,4]},{sku:'DEMO-PIZ-002',name:'Pizza Especial',base:[34,49,65],flavorIds:[1,2,4]},{sku:'DEMO-PIZ-003',name:'Pizza Vegetariana',base:[31,46,61],flavorIds:[0,3,4]},{sku:'DEMO-PIZ-004',name:'Pizza Doce',base:[30,45,60],flavorIds:[5]}];
    const pizzas=[];
    for(const item of prices){
      const product=await tx.product.create({data:{tenantId,sku:item.sku,name:item.name,kind:'PIZZA',price:item.base[0],cost:12}});
      const pizza=await tx.pizzaProduct.create({data:{tenantId,productId:product.id,sizes:{create:sizes.map((size,index)=>({tenantId,sizeId:size.id,price:item.base[index]}))},flavors:{create:item.flavorIds.map(index=>({tenantId,flavorId:flavors[index].id,price:index===2?5:0}))},modifiers:{create:modifiers.map(modifier=>({tenantId,modifierId:modifier.id}))}}});
      pizzas.push(pizza);
    }
    const customers=await tx.party.findMany({where:{tenantId,type:'CUSTOMER'},select:{id:true,name:true,address:true},orderBy:{name:'asc'},take:12});
    const stages=['NEW','NEW','NEW','PREPARING','PREPARING','OVEN','OVEN','READY','READY','OUT_FOR_DELIVERY','OUT_FOR_DELIVERY','NEW'];
    const channels=['COUNTER','PICKUP','DELIVERY','TABLE'];
    const now=new Date();
    for(let index=0;index<28;index++){
      const pizzaIndex=index%pizzas.length, config=prices[pizzaIndex],sizeIndex=index%3,flavorIndex=config.flavorIds[index%config.flavorIds.length],amount=config.base[sizeIndex]+(flavorIndex===2?5:0),customer=customers[index%Math.max(customers.length,1)],status=index<stages.length?stages[index]:'COMPLETED',serviceType=status==='OUT_FOR_DELIVERY'?'DELIVERY':channels[index%channels.length],createdAt=new Date(now.getTime()-(index*2+2)*60000);
      await tx.pizzaOrder.create({data:{tenantId,number:index+1,status,serviceType,paymentState:index>=12||index%3===0?'PAID':'PENDING',customerId:customer?.id??null,customerName:customer?.name??`Cliente demonstração ${index+1}`,address:serviceType==='DELIVERY'?(customer?.address||'Rua Demonstração, 100') : null,notes:index%4===0?'Observação de demonstração para a cozinha':null,total:amount,createdAt,items:{create:{tenantId,pizzaProductId:pizzas[pizzaIndex].id,quantity:1,unitPrice:amount,total:amount,selection:{sizeId:sizes[sizeIndex].id,flavors:[{id:flavors[flavorIndex].id,fraction:1}],doughId:null,crustId:null,modifierIds:[],pricingRule:'HIGHEST_PRICE'}}}}});
    }
    return {pizzas:pizzas.length,tamanhos:sizes.length,sabores:flavors.length,pedidos:28,emAndamento:stages.length};
  },{timeout:60000});
  console.log('Carga fictícia concluída para Venda+ Demonstração:',JSON.stringify(result));
}
main().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>prisma.$disconnect());
