export interface SessionUser {
  id: string;
  email: string;
  isAdmin: boolean;
}

export function assertAuthenticated(user: SessionUser | null): SessionUser {
  if (!user) {
    throw new Error("Unauthorized");
  }

  return user;
}

export function assertAdmin(user: SessionUser | null): SessionUser {
  const sessionUser = assertAuthenticated(user);

  if (!sessionUser.isAdmin) {
    throw new Error("Forbidden");
  }

  return sessionUser;
}
