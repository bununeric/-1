import { createClient } from '@supabase/supabase-js'

// ▼ 1. 請在引號內貼上你的 Supabase Project URL
const supabaseUrl = 'https://tspgaqeaffpohfkkkfuc.supabase.co'

// ▼ 2. 請在引號內貼上你的 anon public key (那串很長的)
const supabaseKey = 'sb_publishable_eiM0CmhKSUfr8lV_6XeR6Q_0sEcf2Ad'

export const supabase = createClient(supabaseUrl, supabaseKey)
