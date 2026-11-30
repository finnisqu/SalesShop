import {describe,expect,it} from 'vitest';
import {supabase,supabaseConfigured,supabaseKey,supabaseUrl,playgroundIdentityClient} from '../lib/supabase';

describe('unit test cloud isolation',()=>{
 it('does not construct real customer clients even without explicit local-QC environment variables',()=>{
  expect(supabase).toBeNull();
  expect(supabaseConfigured).toBe(false);
  expect(supabaseUrl).toBe('');
  expect(supabaseKey).toBe('');
  expect(playgroundIdentityClient).toBeNull();
 });
});
