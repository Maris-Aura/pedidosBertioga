export type DeviceWallets = {
  googlePay: boolean;
  applePay: boolean;
  android: boolean;
  ios: boolean;
};

function isAndroidDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function canUseApplePay() {
  if (typeof window === "undefined") return false;
  const apple = (
    window as Window & {
      ApplePaySession?: { canMakePayments?: () => boolean };
    }
  ).ApplePaySession;
  try {
    return Boolean(apple?.canMakePayments?.());
  } catch {
    return false;
  }
}

async function canUseGooglePay() {
  if (typeof window === "undefined" || typeof window.PaymentRequest !== "function") {
    return false;
  }
  try {
    const request = new PaymentRequest(
      [
        {
          supportedMethods: "https://google.com/pay",
          data: {
            environment: "PRODUCTION",
            apiVersion: 2,
            apiVersionMinor: 0,
            allowedPaymentMethods: [
              {
                type: "CARD",
                parameters: {
                  allowedAuthMethods: ["PAN_ONLY", "CRYPTOGRAM_3DS"],
                  allowedCardNetworks: ["MASTERCARD", "VISA", "ELO"],
                },
              },
            ],
          },
        },
      ],
      {
        total: { label: "Pedido", amount: { currency: "BRL", value: "1.00" } },
      },
    );
    return Boolean(await request.canMakePayment());
  } catch {
    return false;
  }
}

export async function detectDeviceWallets(): Promise<DeviceWallets> {
  const [googlePay, applePay] = await Promise.all([canUseGooglePay(), Promise.resolve(canUseApplePay())]);
  return {
    googlePay,
    applePay,
    android: isAndroidDevice(),
    ios: isIosDevice(),
  };
}
