package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.ReviewEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class ReviewRepository {
    private final Slice4Support support;
    public ReviewRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("reviews",id,ErrorCode.NOT_FOUND,lock);
    }
    public ReviewEntity findById(Long id) {
        return support.dto(row(id,false),ReviewEntity.class);
    }
}
