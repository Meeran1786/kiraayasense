/**
 * Popular areas of the launch cities, as people search for them. Imported
 * listings are filed under the nearest neighbourhood on the map, which is
 * often a small colony ("J V Colony"), so a page for "PGs in Gachibowli"
 * would miss most of Gachibowli. Each area here gathers the neighbourhoods
 * around it; lib/areas.ts decides which listings belong. Nothing is changed
 * on the listings themselves.
 *
 * To add an area, give its centre and any other spellings. `km` is how far it
 * reaches (2 km if left out); between two areas, the nearer one wins.
 */
export interface Area {
  name: string;
  lat: number;
  lng: number;
  km?: number;
  /** Other spellings, matched in addresses and in the names of homes. */
  also?: string[];
}

const a = (name: string, lat: number, lng: number, more: Pick<Area, "km" | "also"> = {}): Area => ({ name, lat, lng, ...more });

/** By city slug (lib/hubs.ts). */
export const AREAS: Record<string, Area[]> = {
  hyderabad: [
    a("Gachibowli", 17.4436, 78.352, { also: ["Gachibowly"] }),
    a("Madhapur", 17.4409, 78.3916),
    a("HITEC City", 17.4508, 78.3835, { also: ["Hitech City", "Hi-Tech City"] }),
    a("Kondapur", 17.4588, 78.3731),
    a("Financial District", 17.413, 78.3386),
    a("Manikonda", 17.4037, 78.3766),
    a("Kukatpally", 17.4931, 78.4054),
    a("KPHB Colony", 17.4922, 78.3974, { also: ["KPHB"] }),
    a("Miyapur", 17.4982, 78.3568),
    a("Chandanagar", 17.4936, 78.3246, { also: ["Chanda Nagar"] }),
    a("Nizampet", 17.5154, 78.3817),
    a("Bachupally", 17.5411, 78.3635),
    a("Ameerpet", 17.4375, 78.4483),
    a("SR Nagar", 17.4452, 78.4449, { also: ["S R Nagar", "S.R. Nagar", "Sanjeeva Reddy Nagar"] }),
    a("Begumpet", 17.4462, 78.463),
    a("Banjara Hills", 17.4177, 78.4399),
    a("Jubilee Hills", 17.4308, 78.4103),
    a("Secunderabad", 17.4337, 78.5007),
    a("Himayat Nagar", 17.404, 78.4835, { also: ["Himayatnagar"] }),
    a("Narayanguda", 17.3981, 78.4885),
    a("Dilsukhnagar", 17.3688, 78.5247, { also: ["Dilsukh Nagar"] }),
    a("LB Nagar", 17.3502, 78.5511, { also: ["L B Nagar", "L.B. Nagar"] }),
    a("Uppal", 17.4025, 78.5613),
    a("Habsiguda", 17.4155, 78.5427),
    a("Mehdipatnam", 17.3943, 78.4343),
    a("Tolichowki", 17.4003, 78.4118, { also: ["Toli Chowki"] }),
  ],
  bengaluru: [
    a("Koramangala", 12.9357, 77.6241),
    a("HSR Layout", 12.9116, 77.6389, { also: ["HSR"] }),
    a("BTM Layout", 12.914, 77.6103, { also: ["BTM"] }),
    a("Marathahalli", 12.9553, 77.6984, { also: ["Marathalli"] }),
    a("Whitefield", 12.9696, 77.7497, { km: 2.5 }),
    a("Bellandur", 12.932, 77.6843, { also: ["Bellanduru"] }),
    a("Electronic City", 12.8436, 77.6687, { km: 3, also: ["Electronics City"] }),
    a("Mahadevapura", 12.9874, 77.6853),
    a("Brookefield", 12.9652, 77.7179, { also: ["Brookfield"] }),
    a("Kundalahalli", 12.9684, 77.7188),
    a("Hoodi", 12.9919, 77.7162),
    a("Indiranagar", 12.9733, 77.6405, { also: ["Indira Nagar"] }),
    a("Domlur", 12.9625, 77.6382),
    a("Madiwala", 12.9238, 77.6176),
    a("Bommanahalli", 12.9035, 77.623),
    a("Haralur", 12.9045, 77.6654),
    a("Jayanagar", 12.9293, 77.5824, { also: ["Jaya Nagar"] }),
    a("JP Nagar", 12.9097, 77.5866, { also: ["J P Nagar", "J.P. Nagar", "J.P Nagar"] }),
    a("Banashankari", 12.9278, 77.5566),
    a("Basavanagudi", 12.9417, 77.5755),
    a("Vijayanagar", 12.9664, 77.5354, { also: ["Vijaya Nagar"] }),
    a("Rajajinagar", 12.9882, 77.5549, { also: ["Rajaji Nagar"] }),
    a("Malleshwaram", 13.0027, 77.5703, { also: ["Malleswaram"] }),
    a("Yeshwanthpur", 13.0236, 77.5542, { also: ["Yeshwanthpura", "Yeshwantpur", "Yesvantpur"] }),
    a("Hebbal", 13.0382, 77.5919),
    a("Kalyan Nagar", 13.0221, 77.6403),
    a("KR Puram", 13.0075, 77.6959, { also: ["K R Puram", "K.R. Puram", "Krishnarajapuram"] }),
    a("CV Raman Nagar", 12.9856, 77.665, { also: ["C V Raman Nagar", "C.V. Raman Nagar"] }),
    a("Yelahanka", 13.1007, 77.5963, { km: 3 }),
    a("Kengeri", 12.923, 77.4843, { km: 2.5 }),
  ],
  delhi: [
    a("Laxmi Nagar", 28.636, 77.2751, { km: 1.5, also: ["Lakshmi Nagar"] }),
    a("Karol Bagh", 28.653, 77.189),
    a("Rajendra Nagar", 28.6397, 77.1834, { also: ["Rajinder Nagar"] }),
    a("Patel Nagar", 28.6496, 77.1644),
    a("Mukherjee Nagar", 28.7126, 77.2144, { also: ["Mukherji Nagar"] }),
    a("GTB Nagar", 28.7027, 77.2079, { also: ["G.T.B. Nagar", "Guru Tegh Bahadur Nagar", "Hudson Lane", "Kingsway Camp"] }),
    a("Kamla Nagar", 28.6807, 77.204),
    a("Saket", 28.5244, 77.2137),
    a("Malviya Nagar", 28.5339, 77.2124),
    a("Hauz Khas", 28.5498, 77.2078),
    a("Green Park", 28.5564, 77.2039),
    a("Munirka", 28.5555, 77.1715),
    a("Vasant Kunj", 28.5292, 77.1541),
    a("Satya Niketan", 28.5875, 77.169),
    a("Lajpat Nagar", 28.5661, 77.2433),
    a("South Extension", 28.5681, 77.2222, { also: ["South Ex"] }),
    a("Greater Kailash", 28.5559, 77.2438),
    a("Kalkaji", 28.5469, 77.2588),
    a("Rajouri Garden", 28.6451, 77.1239),
    a("Janakpuri", 28.6219, 77.0875, { also: ["Janak Puri"] }),
    a("Uttam Nagar", 28.6215, 77.0611),
    a("Dwarka", 28.5921, 77.046, { km: 4 }),
    a("Paschim Vihar", 28.6696, 77.096),
    a("Pitampura", 28.6995, 77.1301, { also: ["Pitam Pura"] }),
    a("Rohini", 28.7162, 77.1171, { km: 3.5 }),
    a("Mayur Vihar", 28.6099, 77.2926),
    a("Preet Vihar", 28.637, 77.293, { km: 1.5 }),
  ],
  mumbai: [
    a("Andheri", 19.1165, 72.8441, { km: 2.5 }),
    a("Powai", 19.1187, 72.9073),
    a("Bandra", 19.06, 72.84),
    a("Goregaon", 19.1663, 72.8483),
    a("Malad", 19.185, 72.8488),
    a("Kandivali", 19.2053, 72.8512, { also: ["Kandivli"] }),
    a("Borivali", 19.2267, 72.8619, { also: ["Borivli"] }),
    a("Dadar", 19.0239, 72.8382),
    a("Ghatkopar", 19.0842, 72.9186),
    a("Chembur", 19.0548, 72.898),
    a("Kurla", 19.066, 72.8796),
    a("Mulund", 19.1712, 72.9561),
    a("Vikhroli", 19.1145, 72.9306),
    a("Vile Parle", 19.1039, 72.8403),
    a("Lower Parel", 19.003, 72.8303),
  ],
};
