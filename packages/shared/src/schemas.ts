import { z } from 'zod';
import { ADMIN_ROLES, ORDER_STATUSES } from './constants';

export const nepalPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s-]/g, '').replace(/^\+977/, ''))
  .refine((val) => /^(97|98)\d{8}$/.test(val), {
    message: 'Enter a valid 10-digit Nepal mobile number (97/98XXXXXXXX)',
  });

export const checkoutSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Full name is required').max(120),
    phone: nepalPhoneSchema,
    email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
    province: z.string().trim().max(120).optional().default(''),
    district: z.string().trim().max(120).optional().default(''),
    address: z.string().trim().min(3, 'Address is required').max(300).optional().or(z.literal('')),
    municipality: z.string().trim().max(120).optional().default(''),
    wardNo: z.string().trim().max(10).optional().default(''),
    streetTole: z.string().trim().max(200).optional().default(''),
    deliveryNotes: z.string().trim().max(500).optional().default(''),
    couponCode: z.string().trim().max(50).optional().default(''),
    paymentMethod: z.enum(['COD', 'FONEPAY']).optional().default('COD'),
    paymentProofUrl: z.string().trim().max(1000).optional().or(z.literal('')),
    pathaoCityId: z.number().int().positive().optional(),
    pathaoCityName: z.string().trim().max(120).optional().default(''),
    pathaoZoneId: z.number().int().positive().optional(),
    pathaoZoneName: z.string().trim().max(120).optional().default(''),
    pathaoAreaId: z.number().int().positive().optional(),
    pathaoAreaName: z.string().trim().max(120).optional().default(''),
    idempotencyKey: z.string().trim().min(8).max(128),
  })
  .refine((data) => Boolean((data.address && data.address.length >= 3) || data.streetTole), {
    message: 'Address is required',
    path: ['address'],
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password must be at most 100 characters');

export const customerRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: nepalPhoneSchema,
  email: z.string().trim().toLowerCase().min(1, 'Email is required').email('Please enter a valid email address').max(254),
  password: passwordSchema,
});

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from the email');

/** Finishes registration (or a sign-in that needs verification) with the emailed code. */
export const verifyEmailSchema = z.object({
  pendingToken: z.string().min(10).max(2000),
  code: otpCodeSchema,
});

export const resendVerificationSchema = z.object({
  pendingToken: z.string().min(10).max(2000),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or mobile number').max(254),
});

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or mobile number').max(254),
  code: otpCodeSchema,
  password: passwordSchema,
});

export const customerLoginSchema = z.object({
  identifier: z.string().trim().min(3, 'Phone number or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const trackOrderSchema = z.object({
  orderNumber: z.string().trim().min(4, 'Order number is required').max(40),
  phone: nepalPhoneSchema,
});

export type TrackOrderInput = z.infer<typeof trackOrderSchema>;

export const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional().default(''),
  trackingUrl: z
    .string()
    .trim()
    .url('Please enter a valid tracking URL')
    .max(1000)
    .optional()
    .or(z.literal('')),
  dispatchToPathao: z.boolean().optional().default(false),
  pathaoCityId: z.number().int().positive().optional(),
  pathaoCityName: z.string().trim().max(120).optional(),
  pathaoZoneId: z.number().int().positive().optional(),
  pathaoZoneName: z.string().trim().max(120).optional(),
  pathaoAreaId: z.number().int().positive().optional(),
  pathaoAreaName: z.string().trim().max(120).optional(),
  recipientName: z.string().trim().max(100).optional(),
  recipientPhone: z.string().trim().max(20).optional(),
  recipientAddress: z.string().trim().max(220).optional(),
  specialInstruction: z.string().trim().max(250).optional(),
  itemQuantity: z.number().int().min(1).optional(),
  itemWeight: z.string().trim().max(10).optional(),
  itemDescription: z.string().trim().max(250).optional(),
  amountToCollect: z.number().min(0).optional(),
  actualCostNpr: z.number().int().min(0).nullable().optional(),
  itemCosts: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        actualCostNpr: z.number().int().min(0).nullable(),
      })
    )
    .optional(),
});

export const adminPasswordSchema = z
  .string()
  .min(10, 'Admin passwords must be at least 10 characters')
  .max(200);

export const adminChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: adminPasswordSchema,
});

export const adminUserCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: adminPasswordSchema,
  role: z.enum(ADMIN_ROLES),
});
