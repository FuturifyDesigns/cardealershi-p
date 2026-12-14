const legacyLocations = new Set(['gaborone, botswana','mogoditshane road, gaborone, botswana','mogoditshane road, gaborone'])
export const publicSettings = {
  name:'SANTA MOTORS',
  location:'4410 Mogoditshane Road, Gaborone',
  hours:'Monday–Saturday · 7:30 AM–6:30 PM\nSunday · 10:30 AM–5:30 PM',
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
  const location=brand.location?.trim()
  const mapLocation=brand.map_location?.trim()
  return {
    ...publicSettings,
    ...brand,
    name: brand.name || publicSettings.name,
    location: location && !legacyLocations.has(location.toLowerCase()) ? location : publicSettings.location,
    map_location: mapLocation && !legacyLocations.has(mapLocation.toLowerCase()) ? mapLocation : '',
    hours: brand.hours?.trim() || publicSettings.hours,
    email: email && !/@[^\s]+\.demo$/i.test(email) ? email : publicSettings.email,
    phone: phone && phone.replace(/\D/g,'') !== '26771000000' ? phone : publicSettings.phone,
    logo: brand.logo || publicSettings.logo,
    facebook: brand.facebook || publicSettings.facebook,
    tiktok: brand.tiktok || publicSettings.tiktok,
    whatsapp: /^https:\/\/wa\.me\/[1-9]\d{7,14}\/?$/.test(whatsapp || '') ? whatsapp : publicSettings.whatsapp,
  }
}
