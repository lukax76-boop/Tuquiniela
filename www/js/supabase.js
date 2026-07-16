// Supabase connection and client initialization module
// Replace the values below with your real Supabase Project credentials

export const supabaseUrl = 'https://uwpodfkhpxbwwmretnvy.supabase.co';
export const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV3cG9kZmtocHhid3dtcmV0bnZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2OTc2MTQsImV4cCI6MjA5OTI3MzYxNH0.XJlg4WAdu8uSZpT2aJsPHlDA_EUln7W7WTxPIQ7-OPI';

// Initialize the Supabase Client using the CDN loaded library
let supabaseClient = null;
try {
  if (window.supabase) {
    supabaseClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
  } else {
    console.error("Supabase SDK not loaded. Make sure the CDN script is included in index.html");
  }
} catch (e) {
  console.error("Failed to initialize Supabase client:", e);
}

export const supabase = supabaseClient;
