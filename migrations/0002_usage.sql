CREATE TRIGGER count_admitted_request AFTER INSERT ON translation_requests
BEGIN
  INSERT INTO usage_daily(day,scope,requests,chars) VALUES (NEW.day,NEW.user_id,1,NEW.input_chars)
    ON CONFLICT(day,scope) DO UPDATE SET requests=requests+1,chars=chars+NEW.input_chars;
  INSERT INTO usage_daily(day,scope,requests,chars) VALUES (NEW.day,'site',1,NEW.input_chars)
    ON CONFLICT(day,scope) DO UPDATE SET requests=requests+1,chars=chars+NEW.input_chars;
END;
