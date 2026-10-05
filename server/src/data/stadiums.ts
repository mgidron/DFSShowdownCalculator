export type RoofType = 'dome' | 'retractable' | 'outdoors';

export interface Stadium {
  name: string;
  city: string;
  lat: number;
  lon: number;
  roof: RoofType;
}

/** Keyed by nflverse `stadium_id`. */
export const STADIUMS: Record<string, Stadium> = {
  ATL97: { name: "Mercedes-Benz Stadium", city: "Atlanta", lat: 33.7554, lon: -84.4008, roof: 'retractable' },
  BAL00: { name: "M&T Bank Stadium", city: "Baltimore", lat: 39.278, lon: -76.6227, roof: 'outdoors' },
  BOS00: { name: "Gillette Stadium", city: "Foxborough", lat: 42.0909, lon: -71.2643, roof: 'outdoors' },
  BUF00: { name: "Highmark Stadium", city: "Orchard Park", lat: 42.7738, lon: -78.787, roof: 'outdoors' },
  CAR00: { name: "Bank of America Stadium", city: "Charlotte", lat: 35.2258, lon: -80.8528, roof: 'outdoors' },
  CHI98: { name: "Soldier Field", city: "Chicago", lat: 41.8623, lon: -87.6167, roof: 'outdoors' },
  CIN00: { name: "Paycor Stadium", city: "Cincinnati", lat: 39.0954, lon: -84.516, roof: 'outdoors' },
  CLE00: { name: "Huntington Bank Field", city: "Cleveland", lat: 41.5061, lon: -81.6995, roof: 'outdoors' },
  DAL00: { name: "AT&T Stadium", city: "Arlington", lat: 32.7473, lon: -97.0945, roof: 'retractable' },
  DEN00: { name: "Empower Field at Mile High", city: "Denver", lat: 39.7439, lon: -105.0201, roof: 'outdoors' },
  DET00: { name: "Ford Field", city: "Detroit", lat: 42.34, lon: -83.0456, roof: 'dome' },
  GNB00: { name: "Lambeau Field", city: "Green Bay", lat: 44.5013, lon: -88.0622, roof: 'outdoors' },
  HOU00: { name: "NRG Stadium", city: "Houston", lat: 29.6847, lon: -95.4107, roof: 'retractable' },
  IND00: { name: "Lucas Oil Stadium", city: "Indianapolis", lat: 39.7601, lon: -86.1639, roof: 'retractable' },
  JAX00: { name: "EverBank Stadium", city: "Jacksonville", lat: 30.3239, lon: -81.6373, roof: 'outdoors' },
  KAN00: { name: "GEHA Field at Arrowhead Stadium", city: "Kansas City", lat: 39.0489, lon: -94.4839, roof: 'outdoors' },
  LAX01: { name: "SoFi Stadium", city: "Inglewood", lat: 33.9535, lon: -118.3392, roof: 'dome' },
  LON00: { name: "Wembley Stadium", city: "London", lat: 51.556, lon: -0.2796, roof: 'outdoors' },
  LON02: { name: "Tottenham Hotspur Stadium", city: "London", lat: 51.6043, lon: -0.0664, roof: 'outdoors' },
  MAD01: { name: "Santiago Bernab\u00e9u", city: "Madrid", lat: 40.4531, lon: -3.6883, roof: 'retractable' },
  MEL00: { name: "Melbourne Cricket Ground", city: "Melbourne", lat: -37.82, lon: 144.9834, roof: 'outdoors' },
  MEX00: { name: "Estadio Banorte", city: "Mexico City", lat: 19.3029, lon: -99.1505, roof: 'outdoors' },
  MIA00: { name: "Hard Rock Stadium", city: "Miami Gardens", lat: 25.958, lon: -80.2389, roof: 'outdoors' },
  MIN01: { name: "U.S. Bank Stadium", city: "Minneapolis", lat: 44.9736, lon: -93.2575, roof: 'dome' },
  MUN01: { name: "Allianz Arena", city: "Munich", lat: 48.2188, lon: 11.6247, roof: 'outdoors' },
  NAS00: { name: "Nissan Stadium", city: "Nashville", lat: 36.1665, lon: -86.7713, roof: 'outdoors' },
  NOR00: { name: "Caesars Superdome", city: "New Orleans", lat: 29.9511, lon: -90.0812, roof: 'dome' },
  NYC01: { name: "MetLife Stadium", city: "East Rutherford", lat: 40.8135, lon: -74.0745, roof: 'outdoors' },
  PAR00: { name: "Stade de France", city: "Saint-Denis", lat: 48.9245, lon: 2.3601, roof: 'outdoors' },
  PHI00: { name: "Lincoln Financial Field", city: "Philadelphia", lat: 39.9008, lon: -75.1675, roof: 'outdoors' },
  PHO00: { name: "State Farm Stadium", city: "Glendale", lat: 33.5276, lon: -112.2626, roof: 'retractable' },
  PIT00: { name: "Acrisure Stadium", city: "Pittsburgh", lat: 40.4468, lon: -80.0158, roof: 'outdoors' },
  RIO00: { name: "Maracan\u00e3 Stadium", city: "Rio de Janeiro", lat: -22.9122, lon: -43.2302, roof: 'outdoors' },
  SEA00: { name: "Lumen Field", city: "Seattle", lat: 47.5952, lon: -122.3316, roof: 'outdoors' },
  SFO01: { name: "Levi's Stadium", city: "Santa Clara", lat: 37.403, lon: -121.97, roof: 'outdoors' },
  TAM00: { name: "Raymond James Stadium", city: "Tampa", lat: 27.9759, lon: -82.5033, roof: 'outdoors' },
  VEG00: { name: "Allegiant Stadium", city: "Las Vegas", lat: 36.0909, lon: -115.1833, roof: 'dome' },
  WAS00: { name: "Northwest Stadium", city: "Landover", lat: 38.9078, lon: -76.8645, roof: 'outdoors' },
};
