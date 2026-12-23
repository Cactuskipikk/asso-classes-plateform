import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { clientAddress } from "./rate-limit";
import { checkCredentials, type SignInFailure } from "./sign-in";
import { refreshSessionToken, SESSION_MAX_AGE_SECONDS } from "./session-token";

class SignInError extends CredentialsSignin {
  constructor(failure: SignInFailure) {
    super();
    this.code = failure;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null;
        const result = await checkCredentials(
          String(credentials.email),
          String(credentials.password),
          clientAddress(request.headers)
        );
        if (result.failure) throw new SignInError(result.failure);
        const { user } = result;
        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id as string;
        token.firstName = user.firstName;
        token.lastName = user.lastName;
        token.sessionVersion = user.sessionVersion;
        // Everyone starts in their own space; the role comes from the database.
        token.space = "OWN";
        return refreshSessionToken(token);
      }
      // Switching spaces: only the choice is taken, the rights are checked below.
      if (trigger === "update") {
        const space = (session as { space?: unknown } | undefined)?.space;
        if (space === "ADMIN" || space === "OWN") token.space = space;
      }
      return refreshSessionToken(token);
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.baseRole = (token.baseRole ?? token.role) as string;
        session.user.canAdmin = Boolean(token.canAdmin);
        session.user.firstName = token.firstName as string;
        session.user.lastName = token.lastName as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
});
