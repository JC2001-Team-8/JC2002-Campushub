import com.jc2001.campustrade.common.DomainException;
import com.jc2001.campustrade.dto.request.*;
import com.jc2001.campustrade.security.*;
import com.jc2001.campustrade.service.impl.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

// Standalone service checks. No live database, HTTP server or user accounts.
public class TradeBoundaryChecks {
    static class Rows extends JdbcTemplate {
        String item, proposal;
        int expiryWrites;
        public List<Map<String,Object>> queryForList(String sql, Object... args) {
            if (sql.contains("FROM users WHERE")) return List.of(Map.of("role","USER","status","ACTIVE"));
            if (sql.contains("FROM swap_proposals p")) return List.of(Map.of(
                "id",41L,"proposer_id",2L,"target_id",3L,"status",proposal));
            if (sql.contains("FROM swap_codes")) return List.of(Map.of(
                "status","ISSUED","code","SWP1234","expires_at",Timestamp.from(Instant.now().minusSeconds(60))));
            throw new AssertionError(sql);
        }
        public Map<String,Object> queryForMap(String sql, Object... args) {
            if (!sql.contains("FROM items WHERE")) throw new AssertionError(sql);
            return Map.of("id",7L,"seller_id",3L,"status",item);
        }
        public int update(String sql, Object... args) {
            if (!sql.startsWith("UPDATE swap_codes SET status='EXPIRED'") ||
                !Arrays.equals(args,new Object[]{41L})) throw new AssertionError(sql);
            expiryWrites++;
            return 1;
        }
    }
    static void login(long id) {
        var user = new AuthenticatedUser(id,"fixture","","ACTIVE",null,List.of());
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(user,null,List.of()));
    }
    static void expect(String name, String error, Runnable action) {
        try { action.run(); }
        catch (DomainException e) {
            if (!error.equals(e.getErrorCode().name())) throw new AssertionError(name,e);
            System.out.println("PASS " + name + " " + error);
            return;
        }
        throw new AssertionError(name + " unexpectedly succeeded");
    }
    public static void main(String[] args) {
        Rows db = new Rows();
        TradingAccess access = new TradingAccess(db);
        var cart = new CartServiceImpl(db,null,access);
        var swap = new SwapServiceImpl(db,null,null,null,null,null,access);
        var add = new AddCartItemRequest();
        add.setItemId(7L);
        var code = new VerifySwapCodeRequest();
        code.setCode("SWP1234");
        try {
            login(4);
            for (String state : List.of("RESERVED","SWAPPING","SOLD","BANNED")) {
                db.item = state;
                String error = state.equals("RESERVED") ? "ITEM_ALREADY_RESERVED" :
                    state.equals("SWAPPING") ? "ITEM_RESERVED_BY_SWAP" : "ITEM_NOT_PURCHASABLE";
                expect("cart-"+state,error,()->cart.addCartItem("cart-key",add));
            }
            for (String state : List.of("PENDING","ACCEPTED")) {
                db.proposal = state;
                expect(state+"-outsider-detail","FORBIDDEN",()->swap.getSwapProposal(41L));
                expect(state+"-outsider-code","FORBIDDEN",()->swap.getSwapCode(41L));
                expect(state+"-outsider-verify","FORBIDDEN",()->swap.verifySwapCode(41L,"verify-key",code));
                expect(state+"-outsider-confirm","FORBIDDEN",()->swap.confirmSwap(41L,"confirm-key",new ConfirmSwapRequest()));
            }
            if (db.expiryWrites != 0) throw new AssertionError("outsider changed code");
            login(2);
            db.proposal = "PENDING";
            expect("pending-read","SWAP_CODE_NOT_ISSUED",()->swap.getSwapCode(41L));
            expect("pending-verify","SWAP_CODE_NOT_ISSUED",()->swap.verifySwapCode(41L,"early-key",code));
            db.proposal = "ACCEPTED";
            expect("expired-correct-code","SWAP_CODE_INVALID",()->swap.verifySwapCode(41L,"expired-key",code));
            if (db.expiryWrites != 1) throw new AssertionError("expected one expiry update attempt");
        } finally { SecurityContextHolder.clearContext(); }
    }
}
