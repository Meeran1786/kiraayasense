/**
 * How each seeded category reads in an English sentence, and its schema.org
 * type. Categories live in the database and admins can add more: one that
 * isn't here falls back to its stored name and to LocalBusiness.
 */
interface Noun {
  /** "a PG", "a school". */
  one?: string;
  /** "PGs", "Schools", for headings. */
  many?: string;
  /** A LocalBusiness or Organization subtype, which is what Google accepts ratings on. */
  schema?: string;
}

const NOUNS: Record<string, Noun> = {
  "housing-pg": { one: "a PG", many: "PGs", schema: "LodgingBusiness" },
  // schema.org's Apartment and House can't carry ratings in Google, so these stay LocalBusiness.
  "housing-flat": { one: "a flat", many: "Flats and apartments" },
  "housing-independent-house": { one: "an independent house", many: "Independent houses" },
  "housing-hostel": { one: "a hostel", many: "Hostels", schema: "Hostel" },
  "housing-hotel-budget": { one: "a budget hotel", many: "Budget hotels", schema: "Hotel" },
  "housing-hotel-luxury": { one: "a luxury hotel", many: "Luxury hotels", schema: "Hotel" },
  "housing-serviced-apartment": { one: "a serviced apartment", many: "Serviced apartments", schema: "LodgingBusiness" },
  "housing-co-living": { one: "a co-living space", many: "Co-living spaces", schema: "LodgingBusiness" },
  "automotive-dealership": { one: "a vehicle dealership", many: "Vehicle dealerships", schema: "AutoDealer" },
  "automotive-service-centre": { one: "a vehicle service centre", many: "Vehicle service centres", schema: "AutoRepair" },
  "automotive-fuel-station": { one: "a fuel station", many: "Fuel stations", schema: "GasStation" },
  "automotive-car-wash": { one: "a car wash", many: "Car washes", schema: "AutoWash" },
  "it-ites-it-services": { one: "an IT services company", many: "IT services companies" },
  "it-ites-bpo-call-centre": { one: "a BPO / call centre", many: "BPOs and call centres" },
  "it-ites-product-company": { one: "a software product company", many: "Software product companies" },
  "education-school": { one: "a school", many: "Schools", schema: "School" },
  "education-college-university": { many: "Colleges and universities", schema: "CollegeOrUniversity" },
  "education-coaching-institute": { one: "a coaching institute", many: "Coaching institutes", schema: "EducationalOrganization" },
  "education-skill-training": { schema: "EducationalOrganization" },
  "healthcare-hospital": { one: "a hospital", many: "Hospitals", schema: "Hospital" },
  "healthcare-clinic": { one: "a clinic", many: "Clinics", schema: "MedicalClinic" },
  "healthcare-diagnostic-lab": { one: "a diagnostic lab", many: "Diagnostic labs", schema: "DiagnosticLab" },
  "healthcare-pharmacy": { one: "a pharmacy", many: "Pharmacies", schema: "Pharmacy" },
  "healthcare-veterinary-clinic": { one: "a veterinary clinic", many: "Veterinary clinics", schema: "VeterinaryCare" },
  "banking-finance-bank": { one: "a bank", many: "Banks", schema: "BankOrCreditUnion" },
  "banking-finance-insurance": { schema: "InsuranceAgency" },
  "ecommerce-retail-supermarket": { one: "a supermarket", many: "Supermarkets", schema: "GroceryStore" },
  "ecommerce-retail-grocery-kirana": { one: "a grocery / kirana store", many: "Grocery and kirana stores", schema: "GroceryStore" },
  "ecommerce-retail-electronics-store": { one: "an electronics store", many: "Electronics stores", schema: "ElectronicsStore" },
  "ecommerce-retail-clothing-footwear": { one: "a clothing and footwear store", many: "Clothing and footwear stores", schema: "ClothingStore" },
  "ecommerce-retail-jewellery": { one: "a jewellery store", many: "Jewellery stores", schema: "JewelryStore" },
  "ecommerce-retail-hardware-paints": { one: "a hardware and paint store", many: "Hardware and paint stores", schema: "HardwareStore" },
  "ecommerce-retail-furniture-home-decor": { one: "a furniture and home decor store", many: "Furniture and home decor stores", schema: "FurnitureStore" },
  "ecommerce-retail-optician": { one: "an optician", many: "Opticians", schema: "Optician" },
  "ecommerce-retail-books-stationery": { one: "a book and stationery shop", many: "Book and stationery shops", schema: "BookStore" },
  "food-hospitality-restaurant": { one: "a restaurant", many: "Restaurants", schema: "Restaurant" },
  "food-hospitality-cloud-kitchen": { one: "a cloud kitchen", many: "Cloud kitchens", schema: "FoodEstablishment" },
  "food-hospitality-cafe": { one: "a cafe", many: "Cafes", schema: "CafeOrCoffeeShop" },
  "food-hospitality-bakery": { one: "a bakery", many: "Bakeries", schema: "Bakery" },
  "food-hospitality-sweet-shop": { one: "a sweet shop", many: "Sweet shops", schema: "FoodEstablishment" },
  "food-hospitality-fast-food": { one: "a fast food outlet", many: "Fast food outlets", schema: "FastFoodRestaurant" },
  "food-hospitality-bar-pub": { one: "a bar", many: "Bars and pubs", schema: "BarOrPub" },
  "food-hospitality-banquet-hall": { one: "a banquet hall", many: "Banquet halls" },
  "food-hospitality-caterer": { one: "a caterer", many: "Caterers" },
  "travel-transport-travel-agency": { one: "a travel agency", many: "Travel agencies", schema: "TravelAgency" },
  "home-services-packers-movers": { schema: "MovingCompany" },
  "home-services-laundry-dry-cleaning": { schema: "DryCleaningOrLaundry" },
  "home-services-tailor": { one: "a tailor", many: "Tailors" },
  "real-estate-broker": { one: "a property broker", many: "Property brokers", schema: "RealEstateAgent" },
  "real-estate-coworking-space": { one: "a coworking space", many: "Coworking spaces" },
  "personal-care-salon-barber": { one: "a salon", many: "Salons and barbers", schema: "HairSalon" },
  "personal-care-beauty-parlour-spa": { many: "Beauty parlours and spas", schema: "BeautySalon" },
  "personal-care-gym-fitness": { one: "a gym", many: "Gyms and fitness centres", schema: "ExerciseGym" },
};

/** "a PG", or null when the category's name doesn't make a noun ("Insurance"). */
export const categoryNoun = (slug: string) => NOUNS[slug]?.one ?? null;
/** "PGs", or null as above. */
export const categoryPlural = (slug: string) => NOUNS[slug]?.many ?? null;
export const schemaType = (slug: string) => NOUNS[slug]?.schema ?? "LocalBusiness";
