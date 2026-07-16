// Billing & Membership management module
import { updateUserMembership, CONFIG_FREE_ACCESS } from './auth.js?v=23.2';

export function validateCardDetails(number, expiry, cvc) {
  // Strip spaces from card number
  const cleanNumber = number.replace(/\s+/g, '');
  if (!/^\d{16}$/.test(cleanNumber)) {
    throw new Error("El número de tarjeta debe tener 16 dígitos / Card number must be 16 digits");
  }

  // Validate expiry date MM/YY
  if (!/^\d{2}\/\d{2}$/.test(expiry)) {
    throw new Error("Formato de fecha de vencimiento inválido (MM/AA) / Invalid expiry format (MM/YY)");
  }

  const [month, year] = expiry.split('/').map(n => parseInt(n, 10));
  if (month < 1 || month > 12) {
    throw new Error("Mes de vencimiento inválido / Invalid expiry month");
  }

  // Simple current year check
  const now = new Date();
  const currentYear = now.getFullYear() % 100;
  const currentMonth = now.getMonth() + 1;

  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    throw new Error("La tarjeta ha expirado / Card has expired");
  }

  // CVC check
  if (!/^\d{3}$/.test(cvc)) {
    throw new Error("El CVC debe tener 3 dígitos / CVC must be 3 digits");
  }

  return true;
}

export function processMembershipPayment(email, planType, cardData) {
  const { holder, number, expiry, cvc } = cardData;
  
  // Validate card inputs
  validateCardDetails(number, expiry, cvc);
  
  // Process activation (6 months validity = 180 days)
  const updatedUser = updateUserMembership(email, planType, 180);
  if (!updatedUser) {
    throw new Error("Usuario no encontrado / User not found");
  }
  
  return {
    success: true,
    user: updatedUser
  };
}

export function checkUserMembership(user) {
  if (CONFIG_FREE_ACCESS) return { active: true, daysLeft: 9999, expiryDate: "Unlimited" };
  if (!user) return { active: false, daysLeft: 0 };
  
  if (!user.membershipActive || !user.membershipExpiry) {
    return { active: false, daysLeft: 0 };
  }

  const now = Date.now();
  const expiry = user.membershipExpiry;

  if (now > expiry) {
    return { active: false, expired: true, daysLeft: 0 };
  }

  const msLeft = expiry - now;
  const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));

  return { active: true, daysLeft: daysLeft, expiryDate: new Date(expiry).toLocaleDateString() };
}
