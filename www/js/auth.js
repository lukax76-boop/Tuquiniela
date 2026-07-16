// User Authentication and Profiles module
import { supabase, supabaseUrl } from './supabase.js?v=23.2';

export const CONFIG_FREE_ACCESS = true; // Set to true to disable membership checks and unlock everything

export const isSupabaseConfigured = supabase && supabaseUrl && !supabaseUrl.includes("YOUR_PROJECT_ID");

export function initAuth() {
  if (isSupabaseConfigured) {
    return []; // No local auth records needed
  }
  let users = localStorage.getItem("tuquiniela_users");
  if (!users) {
    // Pre-populate mock users
    users = [
      {
        email: "admin@tuquiniela.com",
        password: "admin123",
        alias: "AdminPro",
        role: "admin",
        membershipActive: true,
        membershipExpiry: Date.now() + 180 * 24 * 60 * 60 * 1000, // 6 months
        membershipType: "admin"
      },
      {
        email: "player1@tuquiniela.com",
        password: "player123",
        alias: "CristianoGoat",
        role: "player",
        membershipActive: true,
        membershipExpiry: Date.now() + 180 * 24 * 60 * 60 * 1000,
        membershipType: "player"
      },
      {
        email: "player2@tuquiniela.com",
        password: "player123",
        alias: "MessiMagic",
        role: "player",
        membershipActive: true,
        membershipExpiry: Date.now() + 180 * 24 * 60 * 60 * 1000,
        membershipType: "player"
      },
      {
        email: "owner@tuquiniela.com",
        password: "owner123",
        alias: "TuQuinielaOwner",
        role: "owner",
        membershipActive: true,
        membershipExpiry: Date.now() + 365 * 24 * 60 * 60 * 1000,
        membershipType: "admin"
      },
      {
        email: "guest@tuquiniela.com",
        password: "guest123",
        alias: "Invitado",
        role: "player",
        membershipActive: false,
        membershipExpiry: null,
        membershipType: null
      }
    ];
    localStorage.setItem("tuquiniela_users", JSON.stringify(users));
  } else {
    users = JSON.parse(users);
  }
  return users;
}

export function getCurrentUser() {
  if (isSupabaseConfigured) {
    const cached = localStorage.getItem("tuquiniela_supabase_profile");
    return cached ? JSON.parse(cached) : null;
  } else {
    const session = localStorage.getItem("tuquiniela_session");
    if (!session) return null;
    
    // Fetch fresh user data from DB to get updated membership statuses
    const users = initAuth();
    return users.find(u => u.email === session) || null;
  }
}

export async function register(email, alias, password, role) {
  // Validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new Error("Formato de correo inválido / Invalid email format");
  }
  
  if (password.length < 6) {
    throw new Error("Contraseña muy corta (mínimo 6 caracteres) / Password too short (min 6 chars)");
  }
  
  if (!alias || alias.trim() === "") {
    throw new Error("Alias es obligatorio / Alias is required");
  }

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.auth.signUp({
      email: email.toLowerCase(),
      password: password,
      options: {
        data: {
          alias: alias.trim(),
          role: role
        }
      }
    });
    if (error) {
      throw new Error(error.message);
    }
    
    const newUser = {
      email: email.toLowerCase(),
      alias: alias.trim(),
      role: role,
      membershipActive: CONFIG_FREE_ACCESS,
      membershipExpiry: CONFIG_FREE_ACCESS ? Date.now() + 3650 * 24 * 60 * 60 * 1000 : null,
      membershipType: CONFIG_FREE_ACCESS ? role : null
    };
    return newUser;
  } else {
    const users = initAuth();
    const exists = users.some(u => u.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      throw new Error("El correo ya está registrado / Email already registered");
    }

    const newUser = {
      email: email.toLowerCase(),
      alias: alias.trim(),
      password: password,
      role: role,
      membershipActive: CONFIG_FREE_ACCESS,
      membershipExpiry: CONFIG_FREE_ACCESS ? Date.now() + 3650 * 24 * 60 * 60 * 1000 : null,
      membershipType: CONFIG_FREE_ACCESS ? role : null
    };

    users.push(newUser);
    localStorage.setItem("tuquiniela_users", JSON.stringify(users));
    return newUser;
  }
}

export async function login(email, password) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password: password
    });
    if (error) {
      throw new Error(error.message);
    }
    
    // Query profile details
    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();
      
    if (profError) {
      // Create fallback profile if row trigger failed
      const fallbackUser = {
        email: email.toLowerCase(),
        alias: email.split('@')[0],
        role: 'player',
        membershipActive: CONFIG_FREE_ACCESS,
        membershipExpiry: CONFIG_FREE_ACCESS ? Date.now() + 3650 * 24 * 60 * 60 * 1000 : null,
        membershipType: CONFIG_FREE_ACCESS ? 'player' : null
      };
      localStorage.setItem("tuquiniela_supabase_profile", JSON.stringify(fallbackUser));
      localStorage.setItem("tuquiniela_session", email.toLowerCase());
      return fallbackUser;
    }
    
    const formattedProfile = {
      email: profile.email,
      alias: profile.alias,
      role: profile.role,
      membershipActive: profile.membership_active,
      membershipExpiry: profile.membership_expiry ? new Date(profile.membership_expiry).getTime() : null,
      membershipType: profile.membership_type
    };
    
    localStorage.setItem("tuquiniela_supabase_profile", JSON.stringify(formattedProfile));
    localStorage.setItem("tuquiniela_session", email.toLowerCase());
    return formattedProfile;
  } else {
    const users = initAuth();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
    if (!user) {
      throw new Error("Correo o contraseña incorrectos / Incorrect email or password");
    }
    localStorage.setItem("tuquiniela_session", user.email);
    return user;
  }
}

export function logout() {
  localStorage.removeItem("tuquiniela_session");
  localStorage.removeItem("tuquiniela_supabase_profile");
  if (isSupabaseConfigured) {
    supabase.auth.signOut();
  }
}

export async function recoverPassword(email) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase());
    if (error) {
      throw new Error(error.message);
    }
    return true;
  } else {
    const users = initAuth();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      throw new Error("Correo no registrado / Email not registered");
    }
    // Mock recovery process
    console.log(`[AUTH] Sent password recovery email to ${email}. Code: TQ-${Math.floor(1000 + Math.random() * 9000)}`);
    return true;
  }
}

export async function updateUserMembership(email, type, durationDays = 180) {
  if (isSupabaseConfigured) {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + durationDays);

    const { data, error } = await supabase
      .from('profiles')
      .update({
        membership_active: true,
        membership_type: type,
        membership_expiry: expiry.toISOString()
      })
      .eq('email', email.toLowerCase())
      .select()
      .single();

    if (error) {
      return null;
    }
    
    const formatted = {
      email: data.email,
      alias: data.alias,
      role: data.role,
      membershipActive: data.membership_active,
      membershipExpiry: data.membership_expiry ? new Date(data.membership_expiry).getTime() : null,
      membershipType: data.membership_type
    };

    const currentUser = getCurrentUser();
    if (currentUser && currentUser.email === email.toLowerCase()) {
      localStorage.setItem("tuquiniela_supabase_profile", JSON.stringify(formatted));
    }
    return formatted;
  } else {
    const users = initAuth();
    const userIndex = users.findIndex(u => u.email === email);
    if (userIndex === -1) return null;

    users[userIndex].membershipActive = true;
    users[userIndex].membershipType = type;
    users[userIndex].membershipExpiry = Date.now() + durationDays * 24 * 60 * 60 * 1000;

    localStorage.setItem("tuquiniela_users", JSON.stringify(users));
    return users[userIndex];
  }
}
