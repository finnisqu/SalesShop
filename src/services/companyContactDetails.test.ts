import {describe,it,expect} from 'vitest';
import {companyTelephoneHref} from './companyContactDetails';
describe('Company main line dial shortcut',()=>{
 it('preserves country code and separates the extension',()=>{
  expect(companyTelephoneHref('+1 (864) 555-0100 ext. 8')).toBe('tel:+18645550100;ext=8');
  expect(companyTelephoneHref('864-555-0100 x123')).toBe('tel:8645550100;ext=123');
  expect(companyTelephoneHref('864.555.0100')).toBe('tel:8645550100');
 });
 it('does not offer invalid or ambiguous dial targets',()=>{
  expect(companyTelephoneHref(undefined)).toBeUndefined();
  expect(companyTelephoneHref('Office')).toBeUndefined();
  expect(companyTelephoneHref('864-555-0100 / 555-0101')).toBeUndefined();
 });
});
