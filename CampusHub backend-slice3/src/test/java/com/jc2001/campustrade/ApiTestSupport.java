package com.jc2001.campustrade;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * 切片验收测试公共支撑：统一 HTTP 调用、注册/登录/建商品等夹具。
 *
 * <p>数据库为本地 PostgreSQL（Flyway V1~V5）；各用例使用随机用户名隔离，互不依赖执行顺序。
 */
abstract class ApiTestSupport {

    @LocalServerPort
    protected int port;

    @Autowired
    protected TestRestTemplate rest;

    @Autowired
    protected JdbcTemplate jdbc;

    protected final ObjectMapper mapper = new ObjectMapper();

    /**
     * JDK {@code HttpURLConnection} 对「含请求体的 POST/PUT 收到 401」会抛出
     * {@code HttpRetryException: cannot retry ... in streaming mode}。改为缓冲请求体（非流式）
     * 即可正常读取 401 响应，从而验证未登录/上传鉴权等错误分支。
     */
    @BeforeEach
    void useBufferedRequestFactory() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setOutputStreaming(false);
        rest.getRestTemplate().setRequestFactory(factory);
    }

    protected String uniq(String prefix) {
        return prefix + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    }

    /** 注册指定用户名（密码固定 Passw0rd123），断言 201。 */
    protected void register(String username) throws Exception {
        JsonNode r = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", username, "email", username + "@example.com",
                        "password", "Passw0rd123", "nickname", "u"), null, null);
        assertEquals(201, statusOf(r), "注册失败: " + r);
    }

    protected String login(String username, String password) throws Exception {
        JsonNode r = call(HttpMethod.POST, "/api/v1/auth/login",
                Map.of("username", username, "password", password), null, null);
        assertEquals(200, statusOf(r), "登录失败: " + r);
        return r.path("data").path("accessToken").asText();
    }

    /** 注册 + 登录 + 勾选常用区域 [1,2]，返回 Bearer token。 */
    protected String newUser(String prefix) throws Exception {
        String username = uniq(prefix);
        register(username);
        String token = login(username, "Passw0rd123");
        JsonNode zones = call(HttpMethod.PUT, "/api/v1/users/me/trade-zones",
                Map.of("tradeZoneIds", List.of(1, 2)), token, null);
        assertEquals(200, statusOf(zones), "设置区域失败: " + zones);
        return token;
    }

    /** 以卖家身份发布一件在售商品，返回 itemId。 */
    protected long createItem(String token, String title, String swapPreference, long zone) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("title", title);
        body.put("description", "acceptance");
        body.put("categoryId", 1);
        body.put("conditionId", 1);
        body.put("tradeZoneId", zone);
        body.put("estimatedPrice", "30.00");
        body.put("imageUrls", List.of("/static/uploads/x.png"));
        body.put("swapPreference", swapPreference);
        JsonNode created = call(HttpMethod.POST, "/api/v1/items", body, token, "item-" + UUID.randomUUID());
        assertEquals(201, statusOf(created), "创建商品失败: " + created);
        return created.path("data").path("id").asLong();
    }

    protected JsonNode call(HttpMethod method, String path, Object body, String token, String idempotencyKey) throws Exception {
        Map<String, String> headers = new HashMap<>();
        if (idempotencyKey != null) {
            headers.put("Idempotency-Key", idempotencyKey);
        }
        return callWithHeaders(method, path, body, headers, token);
    }

    protected JsonNode callWithHeaders(HttpMethod method, String path, Object body,
                                       Map<String, String> extraHeaders) throws Exception {
        return callWithHeaders(method, path, body, extraHeaders, null);
    }

    protected JsonNode callWithHeaders(HttpMethod method, String path, Object body,
                                       Map<String, String> extraHeaders, String token) throws Exception {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (token != null) {
            headers.setBearerAuth(token);
        }
        if (extraHeaders != null) {
            extraHeaders.forEach(headers::set);
        }
        HttpEntity<String> entity = new HttpEntity<>(
                body == null ? null : mapper.writeValueAsString(body), headers);
        ResponseEntity<String> response = rest.exchange(
                "http://localhost:" + port + path, method, entity, String.class);
        String payload = response.getBody();
        ObjectNode node = payload == null || payload.isBlank()
                ? mapper.createObjectNode()
                : (ObjectNode) mapper.readTree(payload);
        node.put("status", response.getStatusCodeValue());
        return node;
    }

    protected int statusOf(JsonNode node) {
        return node.path("status").asInt();
    }

    protected String codeOf(JsonNode node) {
        return node.path("code").asText();
    }
}
