import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      /** The role in the space in use: "ADMIN" in the administration space. */
      role: string;
      /** The account's own role. */
      baseRole: string;
      /** A teacher or parent with administration rights can switch spaces. */
      canAdmin: boolean;
      firstName: string;
      lastName: string;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    role: string;
    firstName: string;
    lastName: string;
    sessionVersion: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: string;
    baseRole?: string;
    canAdmin?: boolean;
    space?: "ADMIN" | "OWN";
    firstName: string;
    lastName: string;
    sessionVersion: number;
  }
}
