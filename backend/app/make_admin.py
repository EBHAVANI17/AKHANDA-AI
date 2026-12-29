"""Gives an existing account the admin role.

    python -m app.make_admin person@example.com

The person must sign up in the app first. Check the printed account is theirs before confirming:
anyone can sign up with an address they do not own unless email verification is switched on in Neon Auth.
"""

import sys

from app.db import close_pool, connection, migrate


def main(email: str) -> int:
    migrate()
    with connection() as conn:
        rows = conn.execute(
            'SELECT id::text AS id, name, "emailVerified" AS verified, "createdAt" AS created '
            'FROM neon_auth."user" WHERE lower(email) = lower(%s)',
            (email.strip(),),
        ).fetchall()
        if len(rows) != 1:
            print("No account with that email. Sign up in the app first.")
            return 1
        account = rows[0]
        print(f"name={account['name']} email_verified={account['verified']} created={account['created']}")
        if input("Make this account an admin? [y/N] ").strip().lower() != "y":
            print("Nothing changed.")
            return 1
        conn.execute(
            "INSERT INTO scanner.profiles (user_id, email, role) VALUES (%s, %s, 'admin') "
            "ON CONFLICT (user_id) DO UPDATE SET role = 'admin'",
            (account["id"], email.strip().lower()),
        )
    print("Done. Sign out and in again to see the admin page.")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    code = main(sys.argv[1])
    close_pool()
    sys.exit(code)
