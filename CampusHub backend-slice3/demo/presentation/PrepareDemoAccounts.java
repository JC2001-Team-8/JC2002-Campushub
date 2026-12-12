import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.Locale;
import java.util.Map;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

class PrepareDemoAccounts {
    public static void main(String[] args) throws Exception {
        String url = System.getenv("SPRING_DATASOURCE_URL");
        if (url == null || !url.matches("jdbc:postgresql://127[.]0[.]0[.]1:[0-9]+/campus_trade_demo")) {
            throw new IllegalArgumentException("Expected loopback campus_trade_demo JDBC URL");
        }
        try (Connection db = DriverManager.getConnection(url, System.getenv("SPRING_DATASOURCE_USERNAME"),
                System.getenv("SPRING_DATASOURCE_PASSWORD"))) {
            db.setAutoCommit(false);
            try (var check = db.createStatement();
                 var row = check.executeQuery("SELECT current_database(), count(*) FROM flyway_schema_history "
                         + "WHERE success AND version IN ('1','2','3','4','5','6','7')")) {
                if (!row.next() || !"campus_trade_demo".equals(row.getString(1)) || row.getInt(2) != 7) {
                    throw new IllegalStateException("Expected a campus_trade_demo database with Flyway V1–V7");
                }
            }
            Map<String, String> roles = Map.of("admin", "ADMIN", "alice", "USER", "bob", "USER", "carol", "USER");
            var encoder = new BCryptPasswordEncoder();
            try (PreparedStatement query = db.prepareStatement(
                        "SELECT password_hash, role::text FROM users WHERE username=? FOR UPDATE");
                 PreparedStatement update = db.prepareStatement(
                        "UPDATE users SET password_hash=?, version=version+1 WHERE username=?")) {
                for (String username : new String[] {"admin", "alice", "bob", "carol"}) {
                    query.setString(1, username);
                    try (ResultSet account = query.executeQuery()) {
                        if (!account.next() || !roles.get(username).equals(account.getString(2))) {
                            throw new IllegalStateException("Missing classroom account or invalid role: " + username);
                        }
                        if (!account.getString(1).contains("PLACEHOLDERHASH")) {
                            continue;
                        }
                    }
                    String password = System.getenv("CAMPUSHUB_DEMO_" + username.toUpperCase(Locale.ROOT));
                    if (password == null || password.length() < 8 || password.length() > 64
                            || !password.matches("(?s).*[A-Za-z].*") || !password.matches("(?s).*[0-9].*")
                            || password.getBytes(StandardCharsets.UTF_8).length > 72) {
                        throw new IllegalArgumentException("Invalid classroom password for " + username);
                    }
                    update.setString(1, encoder.encode(password));
                    update.setString(2, username);
                    if (update.executeUpdate() != 1) {
                        throw new IllegalStateException("Unexpected update count for " + username);
                    }
                }
            }
            db.commit();
        }
        System.out.println("Classroom seed accounts are ready.");
    }
}
