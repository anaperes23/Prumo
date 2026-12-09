// Stub: OAuth Google usa supabase.auth.signInWithOAuth em routes/auth.tsx.
// Mantido só para não quebrar imports legados.

export const lovable = {
  auth: {
    signInWithOAuth: async () => {
      return {
        redirected: false as const,
        error: new Error(
          "Use supabase.auth.signInWithOAuth({ provider: 'google' }) — integração Lovable removida.",
        ),
        tokens: null,
      };
    },
  },
};
