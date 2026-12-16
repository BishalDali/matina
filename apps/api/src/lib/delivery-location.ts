import { fetchPathaoCities } from './pathao';

const VALLEY_CITY_RE = /kathmandu|lalitpur|bhaktapur|valley/i;

export interface DeliveryLocation {
  cityName: string;
  isValley: boolean;
  province: string;
  district: string;
}

/**
 * Audit F-09: delivery fee and COD eligibility come from the Pathao city the parcel is
 * actually sent to, looked up on the server from Pathao's city list, never from
 * free-text district/province fields sent by the browser.
 */
export async function resolveDeliveryLocation(pathaoCityId: number | null | undefined): Promise<DeliveryLocation | null> {
  if (!pathaoCityId || !Number.isInteger(pathaoCityId) || pathaoCityId <= 0) return null;
  let cities;
  try {
    cities = await fetchPathaoCities();
  } catch {
    throw Object.assign(new Error('Could not verify the delivery city right now. Please try again.'), {
      status: 503,
    });
  }
  const city = cities.find((c) => c.city_id === pathaoCityId);
  if (!city) return null;
  const isValley = VALLEY_CITY_RE.test(city.city_name);
  return {
    cityName: city.city_name,
    isValley,
    province: isValley ? 'Bagmati' : 'Outside Valley',
    district: city.city_name,
  };
}
