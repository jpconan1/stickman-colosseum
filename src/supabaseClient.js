import { createClient } from '@supabase/supabase-js';

// Initialize Supabase Client

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let supabaseInstance = null;

if (supabaseUrl && supabaseAnonKey) {
    try {
        supabaseInstance = createClient(supabaseUrl, supabaseAnonKey);
    } catch (error) {
        console.error("Supabase initialization failed:", error);
    }
} else {
    console.warn("Supabase credentials missing. Cloud features will be disabled.");
}

export const supabase = supabaseInstance;
