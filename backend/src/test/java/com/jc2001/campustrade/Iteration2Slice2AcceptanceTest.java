package com.jc2001.campustrade;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 切片二（商品与检索）后端验收测试：10 个 operationId 的主流程、权限、状态机与并发。
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = {"app.internal.token=test-internal-token"})
class Iteration2Slice2AcceptanceTest extends ApiTestSupport {

    @Test
    @DisplayName("切片2：发布 → 搜索到 → 详情 → 下架后不可见 → 重新上架")
    void publishSearchShelfFlow() throws Exception {
        String seller = newUser("itemseller");
        String title = "S2ITEM" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        long itemId = createItem(seller, title, "NOT_ACCEPTING", 1);

        JsonNode detail = call(HttpMethod.GET, "/api/v1/items/" + itemId, null, null, null);
        assertEquals(200, statusOf(detail));
        assertEquals("IN_SALE", detail.path("data").path("status").asText());
        assertTrue(detail.path("data").path("priceDisclaimer").asText().contains("用户自填估价"),
                "详情应带估价免责声明");

        assertTrue(publicListContains(title, itemId), "在售商品应被公开检索到");

        JsonNode off = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/off-shelf", null, seller, null);
        assertEquals(200, statusOf(off));
        assertEquals("OFF_SHELF", off.path("data").path("status").asText());
        JsonNode offAgain = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/off-shelf", null, seller, null);
        assertEquals(200, statusOf(offAgain), "重复下架应幂等返回成功态: " + offAgain);
        assertEquals("OFF_SHELF", offAgain.path("data").path("status").asText());
        assertFalse(publicListContains(title, itemId), "下架后不应出现在公开列表");

        JsonNode relist = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/relist", null, seller, null);
        assertEquals(200, statusOf(relist));
        JsonNode relistAgain = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/relist", null, seller, null);
        assertEquals(200, statusOf(relistAgain), "重复上架应幂等返回成功态: " + relistAgain);
        assertEquals("IN_SALE", relistAgain.path("data").path("status").asText());
        assertTrue(publicListContains(title, itemId), "重新上架后应再次可见");
    }

    @Test
    @DisplayName("切片2：createItem 幂等重放与同键异体 409")
    void createItemIdempotent() throws Exception {
        String seller = newUser("idemitem");
        String title = "S2IDEM" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String key = "ck-" + UUID.randomUUID();

        Map<String, Object> body = itemBody(title);
        JsonNode first = call(HttpMethod.POST, "/api/v1/items", body, seller, key);
        assertEquals(201, statusOf(first), "首次发布失败: " + first);
        long id = first.path("data").path("id").asLong();

        JsonNode replay = call(HttpMethod.POST, "/api/v1/items", body, seller, key);
        assertEquals(201, statusOf(replay), "同键重放应成功: " + replay);
        assertEquals(id, replay.path("data").path("id").asLong(), "同键重放不得新建商品");

        Map<String, Object> different = itemBody(title + "X");
        JsonNode conflict = call(HttpMethod.POST, "/api/v1/items", different, seller, key);
        assertEquals(409, statusOf(conflict), "同键异体应 409");
        assertEquals("COMMON_IDEMPOTENCY_KEY_REUSED", codeOf(conflict));
    }

    @Test
    @DisplayName("切片2：越权 403、我的物品需登录 401")
    void ownershipAndMyItemsGuard() throws Exception {
        String owner = newUser("owner");
        String other = newUser("other");
        long itemId = createItem(owner, "S2OWN" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);

        JsonNode forbiddenUpdate = call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                Map.of("title", "hack", "version", 0), other, null);
        assertEquals(403, statusOf(forbiddenUpdate), "非本人编辑应 403: " + forbiddenUpdate);
        assertEquals("AUTH_NOT_RESOURCE_OWNER", codeOf(forbiddenUpdate));

        JsonNode forbiddenShelf = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/off-shelf", null, other, null);
        assertEquals(403, statusOf(forbiddenShelf), "非本人下架应 403");

        assertEquals(401, statusOf(call(HttpMethod.GET, "/api/v1/items/mine", null, null, null)),
                "未登录访问 /items/mine 应 401");

        JsonNode mine = call(HttpMethod.GET, "/api/v1/items/mine", null, owner, null);
        assertEquals(200, statusOf(mine));
    }

    @Test
    @DisplayName("切片2：占用态禁改关键字段与下架（409 ITEM_LOCKED_BY_OCCUPATION）")
    void occupationLocksEdits() throws Exception {
        String seller = newUser("locks");
        String buyer = newUser("lockb");
        long itemId = createItem(seller, "S2LOCK" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);

        long cartId = addCart(buyer, itemId);
        submitOrder(buyer, cartId, 1);
        assertEquals("RESERVED", itemStatus(itemId), "下单后商品应进入 RESERVED");

        int version = itemVersion(itemId);
        JsonNode editWhileReserved = call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                Map.of("title", "改名", "version", version), seller, null);
        assertEquals(409, statusOf(editWhileReserved), "占用态改关键字段应 409");
        assertEquals("ITEM_LOCKED_BY_OCCUPATION", codeOf(editWhileReserved));

        JsonNode shelfWhileReserved = call(HttpMethod.POST, "/api/v1/items/" + itemId + "/off-shelf", null, seller, null);
        assertEquals(409, statusOf(shelfWhileReserved), "占用态下架应 409");
        assertEquals("ITEM_LOCKED_BY_OCCUPATION", codeOf(shelfWhileReserved));
    }

    @Test
    @DisplayName("切片2：并发编辑同一 version，恰好 1 成功、1 冲突")
    void concurrentEditOnlyOneWins() throws Exception {
        String seller = newUser("conc");
        long itemId = createItem(seller, "S2CONC" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);
        int version = itemVersion(itemId);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Callable<Integer>> tasks = new ArrayList<>();
        for (String title : List.of("并发A", "并发B")) {
            tasks.add(() -> statusOf(call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                    Map.of("title", title, "version", version), seller, null)));
        }
        List<Future<Integer>> futures = pool.invokeAll(tasks, 30, TimeUnit.SECONDS);
        pool.shutdownNow();

        int success = 0, conflict = 0;
        for (Future<Integer> f : futures) {
            int status = f.get();
            if (status == 200) success++;
            if (status == 409) conflict++;
        }
        assertEquals(1, success, "并发编辑只允许 1 次成功");
        assertEquals(1, conflict, "另一次应为 409");
    }

    @Test
    @DisplayName("切片2：终态（SOLD）不可编辑")
    void terminalStateNotEditable() throws Exception {
        String seller = newUser("term");
        long itemId = createItem(seller, "S2TERM" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);
        jdbc.update("UPDATE items SET status='SOLD' WHERE id=?", itemId);
        int version = itemVersion(itemId);

        JsonNode edit = call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                Map.of("title", "终态改名", "version", version), seller, null);
        assertEquals(409, statusOf(edit));
        assertEquals("ITEM_STATUS_NOT_EDITABLE", codeOf(edit));
    }

    @Test
    @DisplayName("切片2：图片上传限制（401 / 201 / 422 超限 / 422 类型 / 400 空文件）")
    void uploadImageRules() throws Exception {
        byte[] png = new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

        assertEquals(401, statusOf(upload(null, png, MediaType.IMAGE_PNG)), "未登录上传应 401");

        String token = newUser("upload");
        JsonNode ok = upload(token, png, MediaType.IMAGE_PNG);
        assertEquals(201, statusOf(ok), "合法上传应 201: " + ok);
        assertTrue(ok.path("data").path("imageUrl").asText().startsWith("/static/uploads/"));

        JsonNode tooLarge = upload(token, new byte[5 * 1024 * 1024 + 1], MediaType.IMAGE_PNG);
        assertEquals(422, statusOf(tooLarge));
        assertEquals("FILE_TOO_LARGE", codeOf(tooLarge));

        JsonNode wrongType = upload(token, png, MediaType.TEXT_PLAIN);
        assertEquals(422, statusOf(wrongType));
        assertEquals("FILE_TYPE_NOT_ALLOWED", codeOf(wrongType));

        JsonNode empty = upload(token, new byte[0], MediaType.IMAGE_PNG);
        assertEquals(400, statusOf(empty), "空文件应 400: " + empty);
        assertEquals("FILE_EMPTY", codeOf(empty));
    }

    @Test
    @DisplayName("切片2：非法排序 400；占用查询仅本人或管理员")
    void invalidSortAndOccupationAccess() throws Exception {
        String seller = newUser("occ");
        String other = newUser("occother");
        long itemId = createItem(seller, "S2OCC" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);

        JsonNode badSort = call(HttpMethod.GET, "/api/v1/items?sort=price,desc", null, null, null);
        assertEquals(400, statusOf(badSort));
        assertEquals("COMMON_INVALID_SORT_FIELD", codeOf(badSort));

        JsonNode forbidden = call(HttpMethod.GET, "/api/v1/items/" + itemId + "/occupation", null, other, null);
        assertEquals(403, statusOf(forbidden), "非本人查看占用应 403");

        JsonNode owner = call(HttpMethod.GET, "/api/v1/items/" + itemId + "/occupation", null, seller, null);
        assertEquals(200, statusOf(owner));
    }

    @Test
    @DisplayName("切片2：编辑只改标题不清空描述，且区域必须在已勾选范围")
    void updateKeepsDescriptionAndValidatesZone() throws Exception {
        String seller = newUser("upd");
        long itemId = createItem(seller, "S2UPD" + UUID.randomUUID().toString().substring(0, 6), "NOT_ACCEPTING", 1);
        int version = itemVersion(itemId);

        JsonNode updated = call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                Map.of("title", "只改标题", "version", version), seller, null);
        assertEquals(200, statusOf(updated), "编辑失败: " + updated);
        assertEquals("只改标题", updated.path("data").path("title").asText());
        assertEquals("acceptance", updated.path("data").path("description").asText(), "未传 description 不应清空");

        int nextVersion = updated.path("data").path("version").asInt();
        JsonNode zone = call(HttpMethod.PUT, "/api/v1/items/" + itemId,
                Map.of("tradeZoneId", 3, "version", nextVersion), seller, null);
        assertEquals(422, statusOf(zone), "未勾选区域应 422: " + zone);
        assertEquals("ITEM_TRADE_ZONE_NOT_SELECTED", codeOf(zone));
    }

    @Test
    @DisplayName("切片2：管理员不可发布商品")
    void adminCannotCreateItem() throws Exception {
        String username = uniq("adminitem");
        register(username);
        jdbc.update("UPDATE users SET role='ADMIN' WHERE username=?", username);
        String token = login(username, "Passw0rd123");

        JsonNode created = call(HttpMethod.POST, "/api/v1/items",
                itemBody("AdminItem" + UUID.randomUUID().toString().substring(0, 6)), token, "admin-" + UUID.randomUUID());
        assertEquals(403, statusOf(created), "管理员发布应 403: " + created);
        assertEquals("AUTH_FORBIDDEN_TRADING_AS_ADMIN", codeOf(created));
    }

    // ------------------------------------------------------------------
    // 局部辅助
    // ------------------------------------------------------------------

    private Map<String, Object> itemBody(String title) {
        Map<String, Object> body = new HashMap<>();
        body.put("title", title);
        body.put("description", "acceptance");
        body.put("categoryId", 1);
        body.put("conditionId", 1);
        body.put("tradeZoneId", 1);
        body.put("estimatedPrice", "30.00");
        body.put("imageUrls", List.of("/static/uploads/x.png"));
        body.put("swapPreference", "NOT_ACCEPTING");
        return body;
    }

    private boolean publicListContains(String keyword, long itemId) throws Exception {
        JsonNode list = call(HttpMethod.GET, "/api/v1/items?keyword=" + keyword + "&size=100", null, null, null);
        assertEquals(200, statusOf(list), "列表查询失败: " + list);
        for (JsonNode node : list.path("data").path("items")) {
            if (node.path("id").asLong() == itemId) {
                return true;
            }
        }
        return false;
    }

    private long addCart(String token, long itemId) throws Exception {
        JsonNode cart = call(HttpMethod.POST, "/api/v1/cart/items", Map.of("itemId", itemId), token, null);
        assertEquals(201, statusOf(cart), "加购失败: " + cart);
        return cart.path("data").path("id").asLong();
    }

    private void submitOrder(String token, long cartItemId, long zone) throws Exception {
        JsonNode submitted = call(HttpMethod.POST, "/api/v1/orders",
                Map.of("cartItemIds", List.of(cartItemId), "tradeZoneId", zone), token, "order-" + UUID.randomUUID());
        assertEquals(201, statusOf(submitted), "下单失败: " + submitted);
    }

    private String itemStatus(long itemId) throws Exception {
        JsonNode detail = call(HttpMethod.GET, "/api/v1/items/" + itemId, null, null, null);
        assertEquals(200, statusOf(detail));
        return detail.path("data").path("status").asText();
    }

    private int itemVersion(long itemId) throws Exception {
        JsonNode detail = call(HttpMethod.GET, "/api/v1/items/" + itemId, null, null, null);
        assertEquals(200, statusOf(detail));
        return detail.path("data").path("version").asInt();
    }

    private JsonNode upload(String token, byte[] bytes, MediaType partType) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        if (token != null) {
            headers.setBearerAuth(token);
        }
        HttpHeaders fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(partType);
        ByteArrayResource resource = new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return "upload.bin";
            }
        };
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("file", new HttpEntity<>(resource, fileHeaders));
        form.add("purpose", "ITEM_IMAGE");
        HttpEntity<MultiValueMap<String, Object>> request = new HttpEntity<>(form, headers);
        ResponseEntity<String> response = rest.exchange(
                "http://localhost:" + port + "/api/v1/files/images", HttpMethod.POST, request, String.class);
        String payload = response.getBody();
        com.fasterxml.jackson.databind.node.ObjectNode node = payload == null || payload.isBlank()
                ? mapper.createObjectNode()
                : (com.fasterxml.jackson.databind.node.ObjectNode) mapper.readTree(payload);
        node.put("status", response.getStatusCodeValue());
        return node;
    }
}
