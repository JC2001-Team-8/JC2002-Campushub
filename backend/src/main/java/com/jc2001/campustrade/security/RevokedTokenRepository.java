package com.jc2001.campustrade.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Instant;

/** Persists revoked JWT fingerprints without storing bearer credentials. */
@Repository
public class RevokedTokenRepository {
    private final JdbcTemplate jdbc;

    public RevokedTokenRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean isRevoked(String token) {
        Integer count = jdbc.queryForObject(
                "SELECT count(*) FROM revoked_tokens WHERE token_hash=? AND expires_at > now()",
                Integer.class, hash(token));
        return count != null && count > 0;
    }

    public void revoke(String token, Instant expiresAt) {
        jdbc.update("DELETE FROM revoked_tokens WHERE expires_at <= now()");
        jdbc.update("INSERT INTO revoked_tokens(token_hash, expires_at) VALUES (?, ?) " +
                        "ON CONFLICT (token_hash) DO NOTHING",
                hash(token), Timestamp.from(expiresAt));
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte value : digest) {
                hex.append(Character.forDigit((value >>> 4) & 0x0f, 16));
                hex.append(Character.forDigit(value & 0x0f, 16));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }
}
