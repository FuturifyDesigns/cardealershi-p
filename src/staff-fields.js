// Fields use "@" for linked records and "|" for choices.
export const modules = {
 vehicles:['Showroom','vehicle','owner manager','make model year mileage status price','make model trim vin year:number mileage:number condition:used|new status:available|reserved|incoming|hidden price:money purchase_price:money supplier_id:@suppliers transmission:Automatic|Manual|CVT|Other fuel:Petrol|Diesel|Hybrid|Electric|Other colour body_type drivetrain service_history:textarea description:textarea financing:textarea photos:photos','make model year mileage condition status price'],
 leads:['Leads & requests','lead','owner manager sales','name kind vehicle_id assigned_to follow_up status','kind:enquiry|test-drive|reservation|valuation|consignment|contact name email:email phone vehicle_id:@vehicles customer_id:@customers assigned_to:@team status:new|contacted|approved|closed|declined requested_at:date follow_up:date car_details:textarea message:textarea','kind name status'],
 customers:['Customers','customer','owner manager sales','name email phone assigned_to','name email:email phone assigned_to:@team preferences:textarea','name'],
 interactions:['Interactions','interaction','owner manager sales','customer_id lead_id channel notes created_at','customer_id:@customers lead_id:@leads channel:Email|Phone|WhatsApp|In~person|Other notes:textarea','channel notes'],
 deals:['Sales & quotes','deal','owner manager sales','vehicle_id customer_id salesperson_id stage agreed payment_type','vehicle_id:@vehicles customer_id:@customers salesperson_id:@team agreed:money stage:quote|negotiating|reserved|sold|cancelled payment_type:cash|instalment notes:textarea','vehicle_id customer_id salesperson_id agreed stage payment_type'],
 payments:['Payments','payment','owner manager accountant sales','deal_id amount kind method reference created_at','deal_id:@deals kind:payment|deposit|instalment|final amount:money method:Cash|Bank transfer|Card|Mobile money|Other reference','deal_id kind amount method'],
 instalments:['Instalments','instalment','owner manager accountant','deal_id due_date amount','deal_id:@deals amount:money due_date:date','deal_id amount due_date'],
 suppliers:['Suppliers','supplier','owner manager','name type email phone','name type:Supplier|Private~seller|Trade-in email:email phone notes:textarea','name type'],
 orders:['Purchase orders','purchase order','owner manager','supplier_id vehicle_id cost delivery_date status','supplier_id:@suppliers vehicle_id:@vehicles description:textarea cost:money delivery_date:date status:draft|ordered|in-transit|received|cancelled notes:textarea','supplier_id description cost status'],
 expenses:['Expenses','expense','owner manager accountant','vehicle_id category amount expense_date','vehicle_id:@vehicles category:Repairs|Transport|Preparation|Marketing|Administration|Other amount:money expense_date:date notes:textarea','category amount expense_date'],
}

export const leadCustomerFields = ['kind','name','email','phone','message','requested_at','car_details','vehicle_id']
export const leadStaffFields = ['assigned_to','status','follow_up','customer_id']
export const deletableModules = {
  interactions:['owner','manager','sales'],
  leads:['owner','manager'],
  customers:['owner','manager'],
  suppliers:['owner','manager'],
  expenses:['owner','manager','accountant'],
  orders:['owner','manager'],
  payments:['owner','manager','accountant'],
  instalments:['owner','manager','accountant'],
  vehicles:['owner','manager'],
}

// A tilde keeps multiword choices together during parsing.
for (const [key,entry] of Object.entries(modules)) {
  const [label,noun,write,columns,definition,required] = entry
  const fields = Object.fromEntries(definition.replaceAll('Bank transfer','Bank~transfer').replaceAll('Mobile money','Mobile~money').replaceAll('Private seller','Private~seller').replaceAll('In person','In~person').split(' ').map(spec => {
    const [name,type='text'] = spec.split(':')
    return [name,{type,required:required.split(' ').includes(name),table:type.startsWith('@')?type.slice(1):null,
      options:type.includes('|')?type.replaceAll('~',' ').split('|'):null}]
  }))
  modules[key]={label,noun,write:write.split(' '),columns:columns.split(' '),fields}
}
export const roles = {owner:'Owner / Administrator',manager:'Manager',accountant:'Accountant',sales:'Salesperson'}
export const currency = new Set(['price','purchase_price','agreed','cost','amount','revenue','expenses','profit','remaining'])

export const isSellerRequest = kind => ['valuation','consignment'].includes(kind)
