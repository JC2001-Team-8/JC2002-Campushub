import com.jc2001.campustrade.service.impl.*;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.*;

// Isolate the release step after proposal 1 is rejected. No transaction or real DB.
public class SwapReleaseCheck extends JdbcTemplate {
    Set<Long> occupied = new HashSet<>(List.of(7L,8L));
    Set<Long> swapping = new HashSet<>(occupied);
    public List<Map<String,Object>> queryForList(String sql,Object... args) {
        if (!sql.contains("FROM swap_proposals p")) throw new AssertionError(sql);
        return List.of(Map.of("id",1L,"status","REJECTED"));
    }
    public <T> List<T> queryForList(String sql,Class<T> type,Object... args) {
        if (!sql.contains("FROM swap_proposal_items")) throw new AssertionError(sql);
        return List.of(type.cast(7L),type.cast(8L));
    }
    public int update(String sql,Object... args) {
        if (sql.startsWith("UPDATE item_occupations") && args[3].equals(1L))
            return occupied.remove(args[2]) ? 1 : 0;
        if (sql.startsWith("UPDATE items SET status='IN_SALE'"))
            return swapping.remove(args[1]) ? 1 : 0;
        throw new AssertionError(sql);
    }
    public static void main(String[] args) throws Exception {
        var release=SwapServiceImpl.class.getDeclaredMethod("releaseAll",Long.class,Long.class,String.class);
        release.setAccessible(true);
        for(boolean missing : List.of(false,true)) {
            var db=new SwapReleaseCheck();
            if(missing) db.occupied.remove(8L);
            var items=new ItemServiceImpl(db,null,null,null);
            var swaps=new SwapServiceImpl(db,items,null,null,null,null,null);
            release.invoke(swaps,1L,3L,"TARGET_REJECTED");
            System.out.println("missingMatch8="+missing+" stillSwapping="+db.swapping);
            if(!db.occupied.isEmpty() || !db.swapping.equals(missing ? Set.of(8L) : Set.of()))
                throw new AssertionError("Unexpected release behavior");
        }
    }
}
