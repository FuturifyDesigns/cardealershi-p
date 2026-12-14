export const publicSettings = {
  name:'SANTA MOTORS',
  location:'Mogoditshane Road, Gaborone, Botswana',
  email:'santamotors1@gmail.com',
  phone:'+267 74 244 840',
  logo:'/santa-motors-logo.png',
  facebook:'https://www.facebook.com/santamotors1/',
  tiktok:'https://www.tiktok.com/@santamotors1',
  whatsapp:'https://wa.me/26774244840',
}

export function withBrandDefaults(brand = {}) {
  const email=brand.email?.trim()
  const phone=brand.phone?.trim()
  const whatsapp=brand.whatsapp?.trim()
  return {
    ...publicSettings,
    ...brand,
    name: brand.name || publicSettings.name,
    location: brand.location || publicSettings.location,
    email: email && !/@[^\s]+\.demo$/i.test(email) ? email : publicSettings.email,
    phone: phone && phone.replace(/\D/g,'') !== '26771000000' ? phone : publicSettings.phone,
    logo: brand.logo || publicSettings.logo,
    facebook: brand.facebook || publicSettings.facebook,
    tiktok: brand.tiktok || publicSettings.tiktok,
    whatsapp: /^https:\/\/wa\.me\/[1-9]\d{7,14}\/?$/.test(whatsapp || '') ? whatsapp : publicSettings.whatsapp,
  }
}
