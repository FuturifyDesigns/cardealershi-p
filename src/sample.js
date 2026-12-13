export const sampleVehicles = [
  {id: 1,make:'Porsche',model:'Panamera Turbo',year:2021,mileage:26700,price:1295000,condition:'used',status:'available',transmission:'Automatic',fuel:'Petrol',photos:['/cars/utility.jpg','/cars/panamera-rear.jpg'],description:'A low-mileage sports coupé with a driver-focused interior and automatic transmission.'},
  {id: 2,make:'Nissan',model:'Murano',year:2023,mileage:31800,price:329000,condition:'used',status:'available',transmission:'Automatic',fuel:'Petrol',photos:['/cars/hero.jpg','/cars/murano-rear.jpg'],description:'A versatile SUV with a spacious cabin and room for weekend luggage.'},
  {id: 3,make:'McLaren',model:'720S',year:2020,mileage:38400,price:995000,condition:'used',status:'available',transmission:'Automatic',fuel:'Petrol',photos:['/cars/road.jpg','/cars/mclaren-rear.jpg'],description:'A two-seat sports car with an automatic transmission.'},
]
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
  return {
    ...publicSettings,
    ...brand,
    name: brand.name || publicSettings.name,
    location: brand.location || publicSettings.location,
    email: brand.email || publicSettings.email,
    phone: brand.phone || publicSettings.phone,
    logo: brand.logo || publicSettings.logo,
    facebook: brand.facebook || publicSettings.facebook,
    tiktok: brand.tiktok || publicSettings.tiktok,
    whatsapp: brand.whatsapp || publicSettings.whatsapp,
  }
}
