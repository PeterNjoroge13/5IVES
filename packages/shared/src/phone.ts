import { isSupportedCountry, parsePhoneNumberFromString, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/min';

export interface Phone {
  /** "+12025550123" */
  number: string;
  /** "US". Tells how to read numbers saved without a country code. */
  country: string;
}

/** Reads a number the way a person writes it. Null if it can't be a real one. */
export const readPhone = (text: string, country?: string | null): Phone | null => {
  const home = country && isSupportedCountry(country) ? (country as CountryCode) : undefined;
  const p = parsePhoneNumberFromString(text, home);
  return p?.isValid() ? { number: p.number, country: p.country ?? home ?? '' } : null;
};

/** "+254" for "KE". */
export const callingCode = (country: string | null | undefined): string | null =>
  country && isSupportedCountry(country) ? `+${getCountryCallingCode(country as CountryCode)}` : null;
